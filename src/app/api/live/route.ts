import { NextResponse } from "next/server";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import { parseMetricGoals } from "@/lib/defaults";
import { computeMedian, round1 } from "@/lib/metrics";
import { combineDateAndHHMM, diffMinutes, formatOperationalDate } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await ensureSuiteBootstrap();

  const url = new URL(request.url);
  // Staff View is the default for /live; embedded TV Playlist passes hidePhysicians=1
  // so physician names and MD arrival times never appear on the TV Report Card.
  const includePhysicians = url.searchParams.get("hidePhysicians") !== "1";

  const now = new Date();
  const operationalDate = formatOperationalDate(now);

  const [settings, rooms, todayCases, todayCancellations] = await Promise.all([
    prisma.suiteSettings.findUniqueOrThrow({ where: { id: 1 } }),
    prisma.room.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.procedureCase.findMany({
      where: { operationalDate },
      include: {
        complexityTier: true,
        delayReason: true,
        physician: includePhysicians,
      },
      orderBy: [{ wheelsInAt: "asc" }],
    }),
    prisma.cancellationEvent.findMany({
      where: { operationalDate },
      include: { reason: true },
      orderBy: [{ loggedAt: "desc" }],
    }),
  ]);

  const goals = parseMetricGoals(settings.metricGoalsJson);

  const roomBoards = rooms.map((room) => {
    const roomCases = todayCases.filter((c) => c.roomId === room.id);
    const activeCase = roomCases.find((c) => c.status !== "COMPLETED") ?? null;
    const completedCases = roomCases.filter((c) => c.status === "COMPLETED");
    const lastCompleted =
      completedCases.length > 0
        ? completedCases[completedCases.length - 1]
        : null;
    const isDayEnded = room.dayEndedDate === operationalDate;
    const isOnBreak =
      !activeCase &&
      !isDayEnded &&
      room.breakDate === operationalDate &&
      Boolean(room.breakStartedAt);

    let phase:
      | "IDLE"
      | "IN_ROOM"
      | "SCOPE_ACTIVE"
      | "SCOPE_OUT"
      | "TURNING_OVER"
      | "ON_BREAK"
      | "DAY_ENDED" = "IDLE";

    if (activeCase) {
      if (activeCase.status === "SCOPE_ACTIVE") phase = "SCOPE_ACTIVE";
      else if (activeCase.status === "SCOPE_OUT") phase = "SCOPE_OUT";
      else phase = "IN_ROOM";
    } else if (isDayEnded) {
      phase = "DAY_ENDED";
    } else if (isOnBreak) {
      phase = "ON_BREAK";
    } else if (lastCompleted?.wheelsOutAt) {
      const elapsedSinceExit = diffMinutes(lastCompleted.wheelsOutAt, now);
      if (elapsedSinceExit >= 0 && elapsedSinceExit <= settings.maxTurnoverMinutes) {
        phase = "TURNING_OVER";
      }
    }

    const turnoverMinutesElapsed =
      phase === "TURNING_OVER" && lastCompleted?.wheelsOutAt
        ? Math.max(0, round1(diffMinutes(lastCompleted.wheelsOutAt, now)))
        : null;

    const firstCase = roomCases.find((c) => c.isFirstCaseOfDay) ?? null;
    let firstCaseOnTime: boolean | null = null;
    if (firstCase) {
      const targetHHMM =
        firstCase.scheduledStartOverride || settings.defaultFirstCaseTime;
      const deadlineMs =
        combineDateAndHHMM(operationalDate, targetHHMM).getTime() +
        settings.fcotsGraceMinutes * 60000;
      const milestone =
        settings.fcotsMilestone === "SCOPE_IN"
          ? firstCase.scopeInAt
          : firstCase.wheelsInAt;
      if (milestone) {
        firstCaseOnTime = milestone.getTime() <= deadlineMs;
      }
    }

    const roomValidTurnovers = completedCases
      .filter((c) => !c.turnoverExcludedForBreak)
      .map((c) => c.turnoverMinutes)
      .filter(
        (t): t is number =>
          t !== null && t !== undefined && t >= 0 && t <= settings.maxTurnoverMinutes
      );
    const roomMedianTurnover = computeMedian(roomValidTurnovers);

    return {
      roomId: room.id,
      roomName: room.name,
      phase,
      isDayEnded,
      breakStartedAt: isOnBreak ? room.breakStartedAt?.toISOString() ?? null : null,
      completedCount: completedCases.length,
      firstCaseOnTime,
      medianTurnoverMinutes:
        roomMedianTurnover !== null ? round1(roomMedianTurnover) : null,
      turnoverMinutesElapsed,
      lastWheelsOutAt: lastCompleted?.wheelsOutAt?.toISOString() ?? null,
      activeCase: activeCase
        ? {
            id: activeCase.id,
            caseCode: activeCase.caseCode,
            status: activeCase.status,
            tierName: activeCase.complexityTier.name,
            tierColor: activeCase.complexityTier.colorHex,
            scheduledBlockMinutes: activeCase.scheduledBlockMinutes,
            patientClass: activeCase.patientClass,
            isAddOn: activeCase.isAddOn,
            anesthesiaType: activeCase.anesthesiaType,
            delayReasonLabel: activeCase.delayReason?.label ?? null,
            wheelsInAt: activeCase.wheelsInAt.toISOString(),
            patientReadyAt: activeCase.patientReadyAt?.toISOString() ?? null,
            physicianInRoomAt: includePhysicians
              ? (activeCase.physicianInRoomAt?.toISOString() ?? null)
              : null,
            scopeInAt: activeCase.scopeInAt?.toISOString() ?? null,
            scopeOutAt: activeCase.scopeOutAt?.toISOString() ?? null,
            physicianName: includePhysicians
              ? (activeCase.physician?.name ?? null)
              : null,
          }
        : null,
    };
  });

  const allCompleted = todayCases.filter((c) => c.status === "COMPLETED");
  const allActive = todayCases.filter((c) => c.status !== "COMPLETED");
  const allTurnovers = todayCases
    .map((c) => c.turnoverMinutes)
    .filter(
      (t): t is number =>
        t !== null && t !== undefined && t >= 0 && t <= settings.maxTurnoverMinutes
    );
  const suiteMedianTurnover = computeMedian(allTurnovers);

  const firstCasesChecked = roomBoards.filter((r) => r.firstCaseOnTime !== null);
  const firstCasesOnTime = firstCasesChecked.filter((r) => r.firstCaseOnTime).length;

  return NextResponse.json(
    {
      generatedAt: now.toISOString(),
      operationalDate,
      suiteName: settings.suiteName,
      operationalStartTime: settings.operationalStartTime,
      operationalEndTime: settings.operationalEndTime,
      turnoverGoalMinutes: goals.turnoverMinutes.target,
      turnoverWarningMinutes: goals.turnoverMinutes.warning,
      physiciansIncluded: includePhysicians,
      summary: {
        activeRooms: allActive.length,
        totalRooms: rooms.length,
        completedToday: allCompleted.length,
        cancellationsToday: todayCancellations.length,
        addOnsToday: todayCases.filter((c) => c.isAddOn).length,
        medianTurnoverToday:
          suiteMedianTurnover !== null ? round1(suiteMedianTurnover) : null,
        fcotsOnTimeToday: firstCasesOnTime,
        fcotsTotalToday: firstCasesChecked.length,
      },
      rooms: roomBoards,
      recentCancellations: todayCancellations.slice(0, 5).map((c) => ({
        id: c.id,
        reasonLabel: c.reason.label,
        loggedAt: c.loggedAt.toISOString(),
      })),
    },
    {
      headers: { "Cache-Control": "no-store" },
    }
  );
}
