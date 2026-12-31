import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { parseStrictBody, requireAdminPin } from "@/lib/api-utils";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import { resolveSqliteDbPath } from "@/lib/sqlite-path";
import { rollbackSnapshotSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const SQLITE_MAGIC = Buffer.from("SQLite format 3\0", "utf8");
const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+\.(db|bak)$/;

type SnapshotSource = "backups" | "safety";

interface SnapshotItem {
  filename: string;
  source: SnapshotSource;
  sizeBytes: number;
  modifiedAt: string;
}

function getDirs() {
  const dbPath = resolveSqliteDbPath();
  const dbDir = path.dirname(dbPath);
  const backupsDir = path.join(dbDir, "backups");
  return { dbPath, dbDir, backupsDir };
}

function resolveSnapshotPath(
  filename: string,
  source: SnapshotSource
): string | null {
  if (!SAFE_FILENAME_RE.test(filename) || path.basename(filename) !== filename) {
    return null;
  }
  const { dbDir, backupsDir } = getDirs();
  const baseDir = source === "backups" ? backupsDir : dbDir;
  if (source === "safety" && !filename.includes(".pre-restore-")) {
    return null;
  }
  const resolved = path.resolve(/*turbopackIgnore: true*/ baseDir, filename);
  const expectedPrefix = path.resolve(/*turbopackIgnore: true*/ baseDir) + path.sep;
  if (!resolved.startsWith(expectedPrefix)) {
    return null;
  }
  return resolved;
}

function listSnapshots(): SnapshotItem[] {
  const { dbDir, backupsDir } = getDirs();
  const items: SnapshotItem[] = [];

  if (fs.existsSync(/*turbopackIgnore: true*/ backupsDir)) {
    for (const entry of fs.readdirSync(/*turbopackIgnore: true*/ backupsDir)) {
      if (!SAFE_FILENAME_RE.test(entry)) continue;
      const fullPath = path.join(backupsDir, entry);
      try {
        const stat = fs.statSync(/*turbopackIgnore: true*/ fullPath);
        if (!stat.isFile()) continue;
        items.push({
          filename: entry,
          source: "backups",
          sizeBytes: stat.size,
          modifiedAt: stat.mtime.toISOString(),
        });
      } catch {
        // Ignore unreadable entries
      }
    }
  }

  if (fs.existsSync(/*turbopackIgnore: true*/ dbDir)) {
    for (const entry of fs.readdirSync(/*turbopackIgnore: true*/ dbDir)) {
      if (!entry.includes(".pre-restore-") || !entry.endsWith(".bak")) continue;
      if (!SAFE_FILENAME_RE.test(entry)) continue;
      const fullPath = path.join(dbDir, entry);
      try {
        const stat = fs.statSync(/*turbopackIgnore: true*/ fullPath);
        if (!stat.isFile()) continue;
        items.push({
          filename: entry,
          source: "safety",
          sizeBytes: stat.size,
          modifiedAt: stat.mtime.toISOString(),
        });
      } catch {
        // Ignore unreadable entries
      }
    }
  }

  items.sort(
    (a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime()
  );
  return items;
}

export async function GET(request: Request) {
  const denied = await requireAdminPin();
  if (denied) return denied;

  const url = new URL(request.url);
  const downloadName = url.searchParams.get("download");
  if (downloadName) {
    const rawSource = url.searchParams.get("source");
    const source: SnapshotSource = rawSource === "safety" ? "safety" : "backups";
    const filePath = resolveSnapshotPath(downloadName, source);
    if (!filePath || !fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
      return NextResponse.json({ error: "Snapshot not found" }, { status: 404 });
    }
    const buffer = fs.readFileSync(/*turbopackIgnore: true*/ filePath);
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${downloadName}"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const { backupsDir } = getDirs();
  const snapshots = listSnapshots();
  return NextResponse.json({
    backupsDir,
    snapshots,
  });
}

export async function POST(request: Request) {
  const denied = await requireAdminPin();
  if (denied) return denied;

  const parsed = await parseStrictBody(request, rollbackSnapshotSchema);
  if (parsed.error) return parsed.error;

  const { filename, source } = parsed.data;
  const snapshotPath = resolveSnapshotPath(filename, source);
  if (!snapshotPath || !fs.existsSync(/*turbopackIgnore: true*/ snapshotPath)) {
    return NextResponse.json({ error: "Snapshot file not found" }, { status: 404 });
  }

  try {
    const headerBuf = Buffer.alloc(16);
    const fd = fs.openSync(/*turbopackIgnore: true*/ snapshotPath, "r");
    try {
      fs.readSync(fd, headerBuf, 0, 16, 0);
    } finally {
      fs.closeSync(fd);
    }

    if (headerBuf.compare(SQLITE_MAGIC) !== 0) {
      return NextResponse.json(
        { error: "Selected snapshot is not a valid SQLite 3 database." },
        { status: 400 }
      );
    }

    // Verify required BronchDash tables exist before swapping
    const escapedPath = snapshotPath.replace(/'/g, "''");
    let attached = false;
    try {
      await prisma.$executeRawUnsafe(
        `ATTACH DATABASE '${escapedPath}' AS rollback_verify`
      );
      attached = true;
      const tables = await prisma.$queryRawUnsafe<Array<{ name: string }>>(
        `SELECT name FROM rollback_verify.sqlite_master WHERE type='table' AND name IN ('ProcedureCase','SuiteSettings','Room','ComplexityTier')`
      );
      if (tables.length < 4) {
        return NextResponse.json(
          {
            error:
              "Selected snapshot is missing required BronchDash tables.",
          },
          { status: 400 }
        );
      }
    } finally {
      if (attached) {
        await prisma
          .$executeRawUnsafe(`DETACH DATABASE rollback_verify`)
          .catch(() => {});
      }
    }

    const { dbPath, dbDir } = getDirs();
    if (!fs.existsSync(/*turbopackIgnore: true*/ dbDir)) {
      fs.mkdirSync(/*turbopackIgnore: true*/ dbDir, { recursive: true });
    }

    // Save a pre-restore safety copy of the current DB before replacing it
    if (fs.existsSync(/*turbopackIgnore: true*/ dbPath)) {
      const safetyBackupPath = `${dbPath}.pre-restore-${Date.now()}.bak`;
      fs.copyFileSync(/*turbopackIgnore: true*/ dbPath, safetyBackupPath);
    }

    await prisma.$disconnect();

    // Remove stale WAL/SHM sidecars if present before replacing the DB file
    for (const suffix of ["-wal", "-shm"]) {
      const sidecar = `${dbPath}${suffix}`;
      if (fs.existsSync(/*turbopackIgnore: true*/ sidecar)) {
        fs.unlinkSync(/*turbopackIgnore: true*/ sidecar);
      }
    }

    fs.copyFileSync(/*turbopackIgnore: true*/ snapshotPath, dbPath);

    await prisma.$connect();
    await ensureSuiteBootstrap();

    const [casesCount, roomsCount, physiciansCount] = await Promise.all([
      prisma.procedureCase.count(),
      prisma.room.count(),
      prisma.physician.count(),
    ]);

    return NextResponse.json({
      ok: true,
      filename,
      restored: {
        cases: casesCount,
        rooms: roomsCount,
        physicians: physiciansCount,
      },
    });
  } catch (err) {
    console.error("SQLite rollback failed:", err);
    await prisma.$connect().catch(() => {});
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Rollback failed: ${err.message}`
            : "Rollback failed",
      },
      { status: 500 }
    );
  }
}
