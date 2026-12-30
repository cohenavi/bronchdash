import { NextResponse } from "next/server";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import { parseMetricGoals, parseOperationalDays } from "@/lib/defaults";
import { formatOperationalDate } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await ensureSuiteBootstrap();

  const url = new URL(request.url);
  const dateParam = url.searchParams.get("date");
  const operationalDate =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : formatOperationalDate(new Date());

  const [
    settings,
    rooms,
    complexityTiers,
    cancellationReasons,
    physicians,
    delayReasons,
    todayCases,
    todayCancellations,
  ] = await Promise.all([
    prisma.suiteSettings.findUniqueOrThrow({ where: { id: 1 } }),
    prisma.room.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.complexityTier.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.cancellationReason.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
    }),
    prisma.physician.findMany({
      where: { isActive: true },
      orderBy: [{ name: "asc" }],
    }),
    prisma.delayReason.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
    }),
    prisma.procedureCase.findMany({
      where: { operationalDate },
      include: { room: true, complexityTier: true, physician: true, delayReason: true },
      orderBy: [{ wheelsInAt: "asc" }],
    }),
    prisma.cancellationEvent.findMany({
      where: { operationalDate },
      include: { reason: true, complexityTier: true },
      orderBy: [{ loggedAt: "desc" }],
    }),
  ]);

  const roomStates = rooms.map((room) => {
    const roomCases = todayCases.filter((c) => c.roomId === room.id);
    const activeCase = roomCases.find((c) => c.status !== "COMPLETED") ?? null;
    const completedCases = roomCases.filter((c) => c.status === "COMPLETED");
    const lastCompletedCase =
      completedCases.length > 0
        ? completedCases[completedCases.length - 1]
        : null;
    const isDayEnded = room.dayEndedDate === operationalDate;
    const isOnBreak =
      !activeCase &&
      !isDayEnded &&
      room.breakDate === operationalDate &&
      Boolean(room.breakStartedAt);

    let liveStatus:
      | "IDLE"
      | "IN_ROOM"
      | "SCOPE_ACTIVE"
      | "SCOPE_OUT"
      | "TURNOVER"
      | "ON_BREAK"
      | "DAY_ENDED" = "IDLE";
    if (activeCase) {
      liveStatus = activeCase.status as "IN_ROOM" | "SCOPE_ACTIVE" | "SCOPE_OUT";
    } else if (isDayEnded) {
      liveStatus = "DAY_ENDED";
    } else if (isOnBreak) {
      liveStatus = "ON_BREAK";
    } else if (lastCompletedCase?.wheelsOutAt) {
      liveStatus = "TURNOVER";
    }

    const lastWithPhysician = [...roomCases]
      .reverse()
      .find((c) => c.physicianId);

    return {
      id: room.id,
      name: room.name,
      sortOrder: room.sortOrder,
      liveStatus,
      isDayEnded,
      breakStartedAt: isOnBreak ? room.breakStartedAt : null,
      breakExcludedTurnover: Boolean(
        lastCompletedCase && room.breakPrecedingCaseId === lastCompletedCase.id
      ),
      completedTodayCount: completedCases.length,
      totalTodayCount: roomCases.length,
      nextIsFirstCase: roomCases.length === 0,
      activeCase,
      lastCompletedAt: lastCompletedCase?.wheelsOutAt ?? null,
      lastPhysicianId: lastWithPhysician?.physicianId ?? null,
    };
  });

  return NextResponse.json(
    {
      operationalDate,
      serverNow: new Date().toISOString(),
      settings: {
        suiteName: settings.suiteName,
        operationalStartTime: settings.operationalStartTime,
        operationalEndTime: settings.operationalEndTime,
        operationalDays: parseOperationalDays(settings.operationalDaysJson),
        defaultFirstCaseTime: settings.defaultFirstCaseTime,
        fcotsMilestone: settings.fcotsMilestone,
        fcotsGraceMinutes: settings.fcotsGraceMinutes,
        maxTurnoverMinutes: settings.maxTurnoverMinutes,
        pinEnabled: Boolean(settings.adminPin),
        metricGoals: parseMetricGoals(settings.metricGoalsJson),
      },
      rooms: roomStates,
      complexityTiers,
      cancellationReasons,
      physicians,
      delayReasons,
      recentCasesToday: [...todayCases].reverse(),
      recentCancellationsToday: todayCancellations,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
