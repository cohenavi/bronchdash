import { NextResponse } from "next/server";
import {
  clearAdminPinCookie,
  isAdminAuthorized,
  parseStrictBody,
  requireAdminPin,
  setAdminPinCookie,
} from "@/lib/api-utils";
import { parseDashboardConfig } from "@/lib/dashboard-config";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import { parseMetricGoals, parseOperationalDays } from "@/lib/defaults";
import { updateSettingsSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSuiteBootstrap();
  const { authorized, pinEnabled } = await isAdminAuthorized();

  const [settings, rooms, complexityTiers, cancellationReasons, physicians, delayReasons] =
    await Promise.all([
      prisma.suiteSettings.findUniqueOrThrow({ where: { id: 1 } }),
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
    ]);

  return NextResponse.json(
    {
      authorized,
      pinEnabled,
      settings: {
        suiteName: settings.suiteName,
        operationalStartTime: settings.operationalStartTime,
        operationalEndTime: settings.operationalEndTime,
        operationalDays: parseOperationalDays(settings.operationalDaysJson),
        defaultFirstCaseTime: settings.defaultFirstCaseTime,
        fcotsMilestone: settings.fcotsMilestone,
        fcotsGraceMinutes: settings.fcotsGraceMinutes,
        maxTurnoverMinutes: settings.maxTurnoverMinutes,
        pinEnabled,
        metricGoals: parseMetricGoals(settings.metricGoalsJson),
        dashboardConfig: parseDashboardConfig(settings.dashboardConfigJson),
      },
      rooms,
      complexityTiers,
      cancellationReasons,
      physicians,
      delayReasons,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PATCH(request: Request) {
  const denied = await requireAdminPin();
  if (denied) return denied;

  const parsed = await parseStrictBody(request, updateSettingsSchema);
  if (parsed.error) return parsed.error;

  const body = parsed.data;
  const updateData: Record<string, unknown> = {};

  if (body.suiteName !== undefined) updateData.suiteName = body.suiteName;
  if (body.operationalStartTime !== undefined)
    updateData.operationalStartTime = body.operationalStartTime;
  if (body.operationalEndTime !== undefined)
    updateData.operationalEndTime = body.operationalEndTime;
  if (body.operationalDays !== undefined)
    updateData.operationalDaysJson = JSON.stringify(
      Array.from(new Set(body.operationalDays)).sort((a, b) => a - b)
    );
  if (body.defaultFirstCaseTime !== undefined)
    updateData.defaultFirstCaseTime = body.defaultFirstCaseTime;
  if (body.fcotsMilestone !== undefined)
    updateData.fcotsMilestone = body.fcotsMilestone;
  if (body.fcotsGraceMinutes !== undefined)
    updateData.fcotsGraceMinutes = body.fcotsGraceMinutes;
  if (body.maxTurnoverMinutes !== undefined)
    updateData.maxTurnoverMinutes = body.maxTurnoverMinutes;
  if (body.adminPin !== undefined) updateData.adminPin = body.adminPin;
  if (body.metricGoals !== undefined)
    updateData.metricGoalsJson = JSON.stringify(body.metricGoals);
  if (body.dashboardConfig !== undefined)
    updateData.dashboardConfigJson = JSON.stringify(body.dashboardConfig);

  const updated = await prisma.suiteSettings.update({
    where: { id: 1 },
    data: updateData,
  });

  if (body.adminPin !== undefined) {
    if (body.adminPin) {
      await setAdminPinCookie(body.adminPin);
    } else {
      await clearAdminPinCookie();
    }
  }

  return NextResponse.json({
    suiteName: updated.suiteName,
    operationalStartTime: updated.operationalStartTime,
    operationalEndTime: updated.operationalEndTime,
    operationalDays: parseOperationalDays(updated.operationalDaysJson),
    defaultFirstCaseTime: updated.defaultFirstCaseTime,
    fcotsMilestone: updated.fcotsMilestone,
    fcotsGraceMinutes: updated.fcotsGraceMinutes,
    maxTurnoverMinutes: updated.maxTurnoverMinutes,
    pinEnabled: Boolean(updated.adminPin),
    metricGoals: parseMetricGoals(updated.metricGoalsJson),
    dashboardConfig: parseDashboardConfig(updated.dashboardConfigJson),
  });
}
