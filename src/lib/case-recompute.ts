import { prisma } from "./db";
import { diffMinutes, generateAnonymousCaseCode } from "./time";

/**
 * Recomputes `isFirstCaseOfDay`, sequential anonymous `caseCode`, and same-day
 * `turnoverMinutes` for every case in a given `(roomId, operationalDate)` bucket
 * ordered chronologically by `wheelsInAt`.
 */
export async function recomputeRoomDayCases(
  roomId: string,
  operationalDate: string,
  reassignCaseCodes = false
) {
  const [allRooms, cases] = await Promise.all([
    prisma.room.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.procedureCase.findMany({
      where: { roomId, operationalDate },
      orderBy: [{ wheelsInAt: "asc" }, { createdAt: "asc" }],
    }),
  ]);

  const roomNumber = Math.max(1, allRooms.findIndex((r) => r.id === roomId) + 1);

  for (let i = 0; i < cases.length; i++) {
    const curr = cases[i];
    const isFirst = i === 0;
    let turnoverMinutes: number | null = null;
    if (i > 0 && !curr.turnoverExcludedForBreak) {
      const prev = cases[i - 1];
      if (prev.wheelsOutAt) {
        const gap = diffMinutes(prev.wheelsOutAt, curr.wheelsInAt);
        if (gap >= 0) turnoverMinutes = Math.round(gap * 10) / 10;
      }
    }
    const nextCode = reassignCaseCodes
      ? generateAnonymousCaseCode(roomNumber, i + 1)
      : curr.caseCode;

    if (
      curr.isFirstCaseOfDay !== isFirst ||
      curr.turnoverMinutes !== turnoverMinutes ||
      curr.caseCode !== nextCode
    ) {
      await prisma.procedureCase.update({
        where: { id: curr.id },
        data: {
          isFirstCaseOfDay: isFirst,
          turnoverMinutes,
          caseCode: nextCode,
        },
      });
    }
  }
}

export function validateChronologicalTimestamps(ts: {
  wheelsInAt: Date;
  patientReadyAt?: Date | null;
  physicianInRoomAt?: Date | null;
  scopeInAt: Date | null;
  scopeOutAt: Date | null;
  wheelsOutAt: Date | null;
}): string | null {
  const {
    wheelsInAt,
    patientReadyAt = null,
    physicianInRoomAt = null,
    scopeInAt,
    scopeOutAt,
    wheelsOutAt,
  } = ts;
  if (patientReadyAt && patientReadyAt.getTime() < wheelsInAt.getTime()) {
    return "Patient Ready cannot be earlier than Wheels In";
  }
  if (physicianInRoomAt && physicianInRoomAt.getTime() < wheelsInAt.getTime()) {
    return "Physician in Room cannot be earlier than Wheels In";
  }
  if (scopeInAt && scopeInAt.getTime() < wheelsInAt.getTime()) {
    return "Scope In cannot be earlier than Wheels In";
  }
  if (patientReadyAt && scopeInAt && patientReadyAt.getTime() > scopeInAt.getTime()) {
    return "Patient Ready cannot be later than Scope In";
  }
  if (physicianInRoomAt && scopeInAt && physicianInRoomAt.getTime() > scopeInAt.getTime()) {
    return "Physician in Room cannot be later than Scope In";
  }
  if (scopeInAt && scopeOutAt && scopeOutAt.getTime() < scopeInAt.getTime()) {
    return "Scope Out cannot be earlier than Scope In";
  }
  if (!scopeInAt && scopeOutAt) {
    return "Scope Out requires a Scope In timestamp";
  }
  if (scopeOutAt && wheelsOutAt && wheelsOutAt.getTime() < scopeOutAt.getTime()) {
    return "Wheels Out cannot be earlier than Scope Out";
  }
  if (wheelsOutAt && wheelsOutAt.getTime() < wheelsInAt.getTime()) {
    return "Wheels Out cannot be earlier than Wheels In";
  }
  if (patientReadyAt && wheelsOutAt && patientReadyAt.getTime() > wheelsOutAt.getTime()) {
    return "Patient Ready cannot be later than Wheels Out";
  }
  if (
    physicianInRoomAt &&
    wheelsOutAt &&
    physicianInRoomAt.getTime() > wheelsOutAt.getTime()
  ) {
    return "Physician in Room cannot be later than Wheels Out";
  }
  return null;
}
