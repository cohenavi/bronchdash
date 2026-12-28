import { NextResponse } from "next/server";
import { isAdminAuthorized } from "@/lib/api-utils";
import { parseDashboardConfig } from "@/lib/dashboard-config";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import { parseMetricGoals, parseOperationalDays } from "@/lib/defaults";
import { buildReportCard } from "@/lib/metrics";
import { formatOperationalDate, getCompletedWeekWindows } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await ensureSuiteBootstrap();

  const url = new URL(request.url);
  const dateParam = url.searchParams.get("date");
  const referenceDate =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : formatOperationalDate(new Date());

  const windows = getCompletedWeekWindows(referenceDate, 4);
  const earliestDate = windows[0].startDate;
  const latestDate = windows[windows.length - 1].endDate;

  // NOTE: Physician data is intentionally excluded from /api/report-card and the TV Dashboard.
  const [auth, settings, activeRooms, tiers, cases, cancellations] =
    await Promise.all([
      isAdminAuthorized(),
      prisma.suiteSettings.findUniqueOrThrow({ where: { id: 1 } }),
      prisma.room.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      }),
      prisma.complexityTier.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      }),
      prisma.procedureCase.findMany({
        where: {
          operationalDate: { gte: earliestDate, lte: latestDate },
          status: "COMPLETED",
        },
        include: { delayReason: true },
        orderBy: [{ wheelsInAt: "asc" }],
      }),
      prisma.cancellationEvent.findMany({
        where: {
          operationalDate: { gte: earliestDate, lte: latestDate },
        },
        include: { reason: true },
      }),
    ]);

  const payload = buildReportCard(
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
    referenceDate,
    settings.suiteName,
    {
      operationalStartTime: settings.operationalStartTime,
      operationalEndTime: settings.operationalEndTime,
      operationalDays: parseOperationalDays(settings.operationalDaysJson),
      defaultFirstCaseTime: settings.defaultFirstCaseTime,
      fcotsMilestone:
        settings.fcotsMilestone === "SCOPE_IN" ? "SCOPE_IN" : "WHEELS_IN",
      fcotsGraceMinutes: settings.fcotsGraceMinutes,
      maxTurnoverMinutes: settings.maxTurnoverMinutes,
      activeRoomCount: Math.max(1, activeRooms.length),
      metricGoals: parseMetricGoals(settings.metricGoalsJson),
      complexityTiers: tiers,
      rooms: activeRooms.map((r) => ({ id: r.id, name: r.name })),
    }
  );

  return NextResponse.json(
    {
      ...payload,
      dashboardConfig: parseDashboardConfig(settings.dashboardConfigJson),
      adminAuthorized: auth.authorized,
      pinEnabled: auth.pinEnabled,
    },
    {
      headers: { "Cache-Control": "no-store" },
    }
  );
}
