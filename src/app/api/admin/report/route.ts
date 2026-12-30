import { NextResponse } from "next/server";
import { requireAdminPin } from "@/lib/api-utils";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import { parseMetricGoals, parseOperationalDays } from "@/lib/defaults";
import { computeWindowMetrics, extractValidTurnovers, computeMedian, round1 } from "@/lib/metrics";
import { computePhysicianSummary } from "@/lib/physician-metrics";
import {
  addDaysToOperationalDate,
  formatOperationalDate,
  getCompletedWeekWindows,
} from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await requireAdminPin();
  if (denied) return denied;

  await ensureSuiteBootstrap();

  const url = new URL(request.url);
  const preset = url.searchParams.get("preset") || "four_week";
  const fromParam = url.searchParams.get("from");
  const toParam = url.searchParams.get("to");

  const todayStr = formatOperationalDate(new Date());
  const weekWindows = getCompletedWeekWindows(todayStr, 4);
  const lastWeek = weekWindows[weekWindows.length - 1];

  let startDate: string;
  let endDate: string;
  let rangeLabel: string;

  if (
    preset === "custom" &&
    fromParam &&
    toParam &&
    /^\d{4}-\d{2}-\d{2}$/.test(fromParam) &&
    /^\d{4}-\d{2}-\d{2}$/.test(toParam) &&
    fromParam <= toParam
  ) {
    startDate = fromParam;
    endDate = toParam;
    rangeLabel = `Custom Range (${fromParam} to ${toParam})`;
  } else if (preset === "last_week") {
    startDate = lastWeek.startDate;
    endDate = lastWeek.endDate;
    rangeLabel = `Last Completed Week (${lastWeek.label})`;
  } else if (preset === "quarter") {
    endDate = todayStr;
    startDate = addDaysToOperationalDate(todayStr, -89);
    rangeLabel = `Last 90 Days (${startDate} to ${endDate})`;
  } else if (preset === "ytd") {
    endDate = todayStr;
    startDate = `${todayStr.slice(0, 4)}-01-01`;
    rangeLabel = `Year to Date (${startDate} to ${endDate})`;
  } else {
    startDate = weekWindows[0].startDate;
    endDate = lastWeek.endDate;
    rangeLabel = `Rolling 4 Completed Weeks (${startDate} to ${endDate})`;
  }

  // Compute equal-length immediately preceding comparison period
  const startUtc = Date.UTC(
    Number(startDate.slice(0, 4)),
    Number(startDate.slice(5, 7)) - 1,
    Number(startDate.slice(8, 10))
  );
  const endUtc = Date.UTC(
    Number(endDate.slice(0, 4)),
    Number(endDate.slice(5, 7)) - 1,
    Number(endDate.slice(8, 10))
  );
  const spanDays = Math.max(1, Math.round((endUtc - startUtc) / 86400000) + 1);
  const priorEndDate = addDaysToOperationalDate(startDate, -1);
  const priorStartDate = addDaysToOperationalDate(priorEndDate, -(spanDays - 1));
  const priorRangeLabel = `${priorStartDate} to ${priorEndDate}`;

  const [
    settings,
    rooms,
    tiers,
    physicians,
    cases,
    cancellations,
    priorCases,
    priorCancellations,
  ] = await Promise.all([
    prisma.suiteSettings.findUniqueOrThrow({ where: { id: 1 } }),
    prisma.room.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.complexityTier.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.physician.findMany({
      orderBy: [{ name: "asc" }],
    }),
    prisma.procedureCase.findMany({
      where: {
        operationalDate: { gte: startDate, lte: endDate },
        status: "COMPLETED",
      },
      include: {
        room: true,
        complexityTier: true,
        physician: true,
        delayReason: true,
      },
      orderBy: [{ wheelsInAt: "asc" }],
    }),
    prisma.cancellationEvent.findMany({
      where: {
        operationalDate: { gte: startDate, lte: endDate },
      },
      include: { reason: true },
    }),
    prisma.procedureCase.findMany({
      where: {
        operationalDate: { gte: priorStartDate, lte: priorEndDate },
        status: "COMPLETED",
      },
      include: {
        delayReason: true,
      },
      orderBy: [{ wheelsInAt: "asc" }],
    }),
    prisma.cancellationEvent.findMany({
      where: {
        operationalDate: { gte: priorStartDate, lte: priorEndDate },
      },
      include: { reason: true },
    }),
  ]);

  const activeRooms = rooms.filter((r) => r.isActive);
  const metricGoals = parseMetricGoals(settings.metricGoalsJson);
  const operationalDays = parseOperationalDays(settings.operationalDaysJson);
  const fcotsMilestone =
    settings.fcotsMilestone === "SCOPE_IN" ? "SCOPE_IN" : "WHEELS_IN";

  const metricsConfig = {
    operationalStartTime: settings.operationalStartTime,
    operationalEndTime: settings.operationalEndTime,
    operationalDays,
    defaultFirstCaseTime: settings.defaultFirstCaseTime,
    fcotsMilestone,
    fcotsGraceMinutes: settings.fcotsGraceMinutes,
    maxTurnoverMinutes: settings.maxTurnoverMinutes,
    activeRoomCount: Math.max(1, activeRooms.length),
    metricGoals,
    complexityTiers: tiers,
    rooms: activeRooms.map((r) => ({ id: r.id, name: r.name })),
  } as const;

  const metrics = computeWindowMetrics(
    cases.map((c) => ({
      ...c,
      delayReasonLabel: c.delayReason?.label ?? null,
    })),
    cancellations.map((c) => ({
      id: c.id,
      operationalDate: c.operationalDate,
      reasonId: c.reasonId,
      reasonLabel: c.reason.label,
      complexityTierId: c.complexityTierId,
    })),
    {
      startDate,
      endDate,
      label: rangeLabel,
      shortLabel: preset,
    },
    metricsConfig
  );

  const priorMetrics = computeWindowMetrics(
    priorCases.map((c) => ({
      ...c,
      delayReasonLabel: c.delayReason?.label ?? null,
    })),
    priorCancellations.map((c) => ({
      id: c.id,
      operationalDate: c.operationalDate,
      reasonId: c.reasonId,
      reasonLabel: c.reason.label,
      complexityTierId: c.complexityTierId,
    })),
    {
      startDate: priorStartDate,
      endDate: priorEndDate,
      label: priorRangeLabel,
      shortLabel: "prior",
    },
    metricsConfig
  );

  const roomBreakdown = activeRooms.map((room) => {
    const rCases = cases.filter((c) => c.roomId === room.id);
    const turn = computeMedian(
      extractValidTurnovers(rCases, settings.maxTurnoverMinutes).validGaps
    );
    return {
      roomId: room.id,
      roomName: room.name,
      completedCases: rCases.length,
      medianTurnoverMinutes: turn !== null ? round1(turn) : null,
      addOnCount: rCases.filter((c) => c.isAddOn).length,
    };
  });

  const physicianSummary = computePhysicianSummary(
    cases.map((c) => ({
      id: c.id,
      operationalDate: c.operationalDate,
      roomId: c.roomId,
      roomName: c.room.name,
      physicianId: c.physicianId,
      physicianName: c.physician?.name ?? null,
      isFirstCaseOfDay: c.isFirstCaseOfDay,
      scheduledStartOverride: c.scheduledStartOverride,
      scheduledBlockMinutes: c.scheduledBlockMinutes,
      wheelsInAt: c.wheelsInAt,
      patientReadyAt: c.patientReadyAt,
      physicianInRoomAt: c.physicianInRoomAt,
      scopeInAt: c.scopeInAt,
      scopeOutAt: c.scopeOutAt,
      wheelsOutAt: c.wheelsOutAt,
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
      fcotsMilestone,
      fcotsGraceMinutes: settings.fcotsGraceMinutes,
    }
  );

  return NextResponse.json(
    {
      generatedAt: new Date().toISOString(),
      suiteName: settings.suiteName,
      preset,
      startDate,
      endDate,
      rangeLabel,
      priorStartDate,
      priorEndDate,
      priorRangeLabel,
      goals: metricGoals,
      metrics,
      priorMetrics,
      roomBreakdown,
      physicianSummary,
    },
    {
      headers: { "Cache-Control": "no-store" },
    }
  );
}
