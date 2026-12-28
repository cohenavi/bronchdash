import fs from "fs";
import os from "os";
import path from "path";
import { NextResponse } from "next/server";
import { requireAdminPin } from "@/lib/api-utils";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import { resolveSqliteDbPath } from "@/lib/sqlite-path";

export const dynamic = "force-dynamic";

const SQLITE_MAGIC = Buffer.from("SQLite format 3\0", "utf8");
const MAX_RESTORE_BYTES = 50 * 1024 * 1024; // 50 MB

export async function POST(request: Request) {
  const denied = await requireAdminPin();
  if (denied) return denied;

  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json(
      { error: "Expected multipart form data with a 'file' field." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!file || !(file instanceof File)) {
    return NextResponse.json(
      { error: "No SQLite backup file provided." },
      { status: 400 }
    );
  }

  if (file.size < 100 || file.size > MAX_RESTORE_BYTES) {
    return NextResponse.json(
      { error: "Backup file size is invalid (must be between 100B and 50MB)." },
      { status: 400 }
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (buffer.subarray(0, 16).compare(SQLITE_MAGIC) !== 0) {
    return NextResponse.json(
      { error: "Uploaded file is not a valid SQLite 3 database." },
      { status: 400 }
    );
  }

  const tmpPath = path.join(
    os.tmpdir(),
    `bronchdash-restore-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.db`
  );
  const escapedTmp = tmpPath.replace(/'/g, "''");

  try {
    fs.writeFileSync(tmpPath, buffer);

    // Verify schema tables and SQLite integrity before swapping
    let attached = false;
    try {
      await prisma.$executeRawUnsafe(
        `ATTACH DATABASE '${escapedTmp}' AS restore_verify`
      );
      attached = true;
      const tables = await prisma.$queryRawUnsafe<Array<{ name: string }>>(
        `SELECT name FROM restore_verify.sqlite_master WHERE type='table' AND name IN ('ProcedureCase','SuiteSettings','Room','ComplexityTier')`
      );
      if (tables.length < 4) {
        return NextResponse.json(
          {
            error:
              "Uploaded SQLite database is missing required BronchDash tables.",
          },
          { status: 400 }
        );
      }
    } finally {
      if (attached) {
        await prisma.$executeRawUnsafe(`DETACH DATABASE restore_verify`).catch(() => {});
      }
    }

    const targetPath = resolveSqliteDbPath();
    const targetDir = path.dirname(targetPath);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    // Save a pre-restore safety snapshot alongside the database
    if (fs.existsSync(targetPath)) {
      const safetyBackupPath = `${targetPath}.pre-restore-${Date.now()}.bak`;
      fs.copyFileSync(targetPath, safetyBackupPath);
    }

    await prisma.$disconnect();

    // Remove stale WAL/SHM sidecars if present before replacing the DB file
    for (const suffix of ["-wal", "-shm"]) {
      const sidecar = `${targetPath}${suffix}`;
      if (fs.existsSync(sidecar)) {
        fs.unlinkSync(sidecar);
      }
    }

    fs.copyFileSync(tmpPath, targetPath);

    await prisma.$connect();
    await ensureSuiteBootstrap();

    const [casesCount, roomsCount, physiciansCount] = await Promise.all([
      prisma.procedureCase.count(),
      prisma.room.count(),
      prisma.physician.count(),
    ]);

    return NextResponse.json({
      ok: true,
      restored: {
        cases: casesCount,
        rooms: roomsCount,
        physicians: physiciansCount,
      },
    });
  } catch (err) {
    console.error("SQLite restore failed:", err);
    await prisma.$connect().catch(() => {});
    return NextResponse.json(
      { error: "Failed to restore database backup." },
      { status: 500 }
    );
  } finally {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup
    }
  }
}
