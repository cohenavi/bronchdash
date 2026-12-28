import fs from "fs";
import os from "os";
import path from "path";
import { NextResponse } from "next/server";
import { requireAdminPin } from "@/lib/api-utils";
import { prisma } from "@/lib/db";
import { formatOperationalDate } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await requireAdminPin();
  if (denied) return denied;

  const tmpPath = path.join(
    os.tmpdir(),
    `bronchdash-backup-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.db`
  );
  const escaped = tmpPath.replace(/'/g, "''");

  try {
    // VACUUM INTO creates a clean, consistent, transactionally safe snapshot of the live SQLite DB
    await prisma.$executeRawUnsafe(`VACUUM INTO '${escaped}'`);
    const buffer = fs.readFileSync(tmpPath);
    const dateStamp = formatOperationalDate(new Date());
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="bronchdash-backup-${dateStamp}.db"`,
        "Content-Length": String(buffer.length),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("SQLite backup failed:", err);
    return NextResponse.json(
      { error: "Failed to generate database backup." },
      { status: 500 }
    );
  } finally {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore temp cleanup error
    }
  }
}
