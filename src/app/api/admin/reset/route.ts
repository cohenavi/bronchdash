import { NextResponse } from "next/server";
import {
  parseStrictBody,
  requireAdminPin,
  setAdminPinCookie,
} from "@/lib/api-utils";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import { DEFAULT_SUITE_SETTINGS } from "@/lib/defaults";
import { adminResetDatabaseSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = await requireAdminPin();
  if (denied) return denied;

  const parsed = await parseStrictBody(request, adminResetDatabaseSchema);
  if (parsed.error) return parsed.error;

  const { mode } = parsed.data;

  if (mode === "CLEAR_RECORDS") {
    const [deletedCancellations, deletedCases] = await prisma.$transaction([
      prisma.cancellationEvent.deleteMany(),
      prisma.procedureCase.deleteMany(),
      prisma.room.updateMany({ data: { dayEndedDate: null } }),
    ]);

    return NextResponse.json({
      ok: true,
      mode,
      deletedCases: deletedCases.count,
      deletedCancellations: deletedCancellations.count,
    });
  }

  // FACTORY_RESET: wipe all tables and re-bootstrap clean default configuration (zero cases/cancellations)
  const [deletedCancellations, deletedCases] = await prisma.$transaction([
    prisma.cancellationEvent.deleteMany(),
    prisma.procedureCase.deleteMany(),
    prisma.room.deleteMany(),
    prisma.complexityTier.deleteMany(),
    prisma.cancellationReason.deleteMany(),
    prisma.physician.deleteMany(),
    prisma.delayReason.deleteMany(),
    prisma.suiteSettings.deleteMany(),
  ]);

  await ensureSuiteBootstrap();

  // Keep current admin session valid for the newly restored default PIN
  if (DEFAULT_SUITE_SETTINGS.adminPin) {
    await setAdminPinCookie(DEFAULT_SUITE_SETTINGS.adminPin);
  }

  return NextResponse.json({
    ok: true,
    mode,
    deletedCases: deletedCases.count,
    deletedCancellations: deletedCancellations.count,
  });
}
