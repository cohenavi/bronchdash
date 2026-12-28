import { NextResponse } from "next/server";
import {
  isAdminAuthorized,
  parseStrictBody,
  requireAdminPin,
} from "@/lib/api-utils";
import {
  recomputeRoomDayCases,
  validateChronologicalTimestamps,
} from "@/lib/case-recompute";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import { computePhysicianSummary } from "@/lib/physician-metrics";
import { adminCreateCaseSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await ensureSuiteBootstrap();
  const { authorized, pinEnabled } = await isAdminAuthorized();
  const settings = await prisma.suiteSettings.findUniqueOrThrow({ where: { id: 1 } });

  if (!authorized) {
    return NextResponse.json(
      {
        authorized: false,
        pinEnabled,
        suiteName: settings.suiteName,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const url = new URL(request.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const roomId = url.searchParams.get("roomId");
  const tierId = url.searchParams.get("tierId");
  const physicianId = url.searchParams.get("physicianId");
  const complicationsOnly = url.searchParams.get("complicationsOnly") === "true";

  const dateFilter: { gte?: string; lte?: string } = {};
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) dateFilter.gte = from;
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) dateFilter.lte = to;

  const caseWhere: Record<string, unknown> = {};
  if (Object.keys(dateFilter).length > 0) caseWhere.operationalDate = dateFilter;
  if (roomId && roomId !== "ALL") caseWhere.roomId = roomId;
  if (tierId && tierId !== "ALL") caseWhere.complexityTierId = tierId;
  if (physicianId && physicianId !== "ALL") {
    caseWhere.physicianId = physicianId === "UNASSIGNED" ? null : physicianId;
  }
  if (complicationsOnly) {
    caseWhere.OR = [
      { complicationPneumothorax: true },
      { bleedingNashvilleGrade: { not: null } },
      { sedationUnplannedIntubation: true },
      { sedationReversalAgentUsed: true },
      { unplannedEscalationAdmission: true },
    ];
  }

  const cancelWhere: Record<string, unknown> = {};
  if (Object.keys(dateFilter).length > 0) cancelWhere.operationalDate = dateFilter;
  if (tierId && tierId !== "ALL") cancelWhere.complexityTierId = tierId;

  const [
    cases,
    cancellations,
    rooms,
    complexityTiers,
    cancellationReasons,
    physicians,
    delayReasons,
    totalCases,
    totalCancellations,
  ] = await Promise.all([
    prisma.procedureCase.findMany({
      where: caseWhere,
      include: { room: true, complexityTier: true, physician: true, delayReason: true },
      orderBy: [{ operationalDate: "desc" }, { wheelsInAt: "desc" }],
      take: 500,
    }),
    prisma.cancellationEvent.findMany({
      where: cancelWhere,
      include: { reason: true, complexityTier: true },
      orderBy: [{ operationalDate: "desc" }, { loggedAt: "desc" }],
      take: 500,
    }),
    prisma.room.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.complexityTier.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.cancellationReason.findMany({
      orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
    }),
    prisma.physician.findMany({
      orderBy: [{ name: "asc" }],
    }),
    prisma.delayReason.findMany({
      orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
    }),
    prisma.procedureCase.count(),
    prisma.cancellationEvent.count(),
  ]);

  const physicianSummary = computePhysicianSummary(
    cases.map((c) => ({
      operationalDate: c.operationalDate,
      physicianId: c.physicianId,
      physicianName: c.physician?.name ?? null,
      roomName: c.room.name,
      isFirstCaseOfDay: c.isFirstCaseOfDay,
      scheduledStartOverride: c.scheduledStartOverride,
      scheduledBlockMinutes: c.scheduledBlockMinutes,
      wheelsInAt: c.wheelsInAt,
      patientReadyAt: c.patientReadyAt,
      physicianInRoomAt: c.physicianInRoomAt,
      scopeInAt: c.scopeInAt,
      scopeOutAt: c.scopeOutAt,
      status: c.status,
      complicationPneumothorax: c.complicationPneumothorax,
      bleedingNashvilleGrade: c.bleedingNashvilleGrade,
      sedationUnplannedIntubation: c.sedationUnplannedIntubation,
      sedationReversalAgentUsed: c.sedationReversalAgentUsed,
      unplannedEscalationAdmission: c.unplannedEscalationAdmission,
    })),
    physicians,
    {
      defaultFirstCaseTime: settings.defaultFirstCaseTime,
      fcotsMilestone:
        settings.fcotsMilestone === "SCOPE_IN" ? "SCOPE_IN" : "WHEELS_IN",
      fcotsGraceMinutes: settings.fcotsGraceMinutes,
    }
  );

  return NextResponse.json(
    {
      authorized: true,
      pinEnabled,
      suiteName: settings.suiteName,
      defaultFirstCaseTime: settings.defaultFirstCaseTime,
      cases,
      cancellations,
      rooms,
      complexityTiers,
      cancellationReasons,
      physicians,
      delayReasons,
      physicianSummary,
      counts: {
        totalCases,
        totalCancellations,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: Request) {
  const denied = await requireAdminPin();
  if (denied) return denied;

  const parsed = await parseStrictBody(request, adminCreateCaseSchema);
  if (parsed.error) return parsed.error;

  const body = parsed.data;
  const [room, tier] = await Promise.all([
    prisma.room.findUnique({ where: { id: body.roomId } }),
    prisma.complexityTier.findUnique({ where: { id: body.complexityTierId } }),
  ]);

  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }
  if (!tier) {
    return NextResponse.json({ error: "Complexity tier not found" }, { status: 404 });
  }
  if (body.physicianId) {
    const physician = await prisma.physician.findUnique({
      where: { id: body.physicianId },
    });
    if (!physician) {
      return NextResponse.json({ error: "Physician not found" }, { status: 404 });
    }
  }
  if (body.delayReasonId) {
    const delayReason = await prisma.delayReason.findUnique({
      where: { id: body.delayReasonId },
    });
    if (!delayReason) {
      return NextResponse.json({ error: "Delay reason not found" }, { status: 404 });
    }
  }

  const wheelsInAt = new Date(body.wheelsInAt);
  const patientReadyAt = body.patientReadyAt ? new Date(body.patientReadyAt) : null;
  const physicianInRoomAt = body.physicianInRoomAt
    ? new Date(body.physicianInRoomAt)
    : null;
  const scopeInAt = body.scopeInAt ? new Date(body.scopeInAt) : null;
  const scopeOutAt = body.scopeOutAt ? new Date(body.scopeOutAt) : null;
  const wheelsOutAt = body.wheelsOutAt ? new Date(body.wheelsOutAt) : null;

  const tsError = validateChronologicalTimestamps({
    wheelsInAt,
    patientReadyAt,
    physicianInRoomAt,
    scopeInAt,
    scopeOutAt,
    wheelsOutAt,
  });
  if (tsError) {
    return NextResponse.json({ error: tsError }, { status: 400 });
  }

  const inferredStatus =
    body.status ??
    (wheelsOutAt
      ? "COMPLETED"
      : scopeOutAt
      ? "SCOPE_OUT"
      : scopeInAt
      ? "SCOPE_ACTIVE"
      : "IN_ROOM");

  if (inferredStatus === "COMPLETED" && !wheelsOutAt) {
    return NextResponse.json(
      { error: "Completed cases require a Wheels Out timestamp" },
      { status: 400 }
    );
  }

  const created = await prisma.procedureCase.create({
    data: {
      caseCode: "TEMP",
      operationalDate: body.operationalDate,
      roomId: body.roomId,
      complexityTierId: body.complexityTierId,
      physicianId: body.physicianId ?? null,
      patientClass: body.patientClass ?? "OUTPATIENT",
      isAddOn: body.isAddOn ?? false,
      anesthesiaType: body.anesthesiaType ?? "MOD_SED",
      delayReasonId: body.delayReasonId ?? null,
      isFirstCaseOfDay: false,
      scheduledStartOverride: body.scheduledStartOverride ?? null,
      scheduledBlockMinutes: body.scheduledBlockMinutes,
      wheelsInAt,
      patientReadyAt,
      physicianInRoomAt,
      scopeInAt,
      scopeOutAt,
      wheelsOutAt,
      turnoverMinutes: null,
      status: inferredStatus,
      complicationPneumothorax: body.complicationPneumothorax ?? false,
      bleedingNashvilleGrade: body.bleedingNashvilleGrade ?? null,
      sedationUnplannedIntubation: body.sedationUnplannedIntubation ?? false,
      sedationReversalAgentUsed: body.sedationReversalAgentUsed ?? false,
      unplannedEscalationAdmission: body.unplannedEscalationAdmission ?? false,
    },
  });

  await recomputeRoomDayCases(body.roomId, body.operationalDate, true);

  const hydrated = await prisma.procedureCase.findUniqueOrThrow({
    where: { id: created.id },
    include: { room: true, complexityTier: true, physician: true, delayReason: true },
  });

  return NextResponse.json(hydrated, { status: 201 });
}
