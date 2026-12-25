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
    if (i > 0) {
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
  scopeInAt: Date | null;
  scopeOutAt: Date | null;
  wheelsOutAt: Date | null;
}): string | null {
  const { wheelsInAt, scopeInAt, scopeOutAt, wheelsOutAt } = ts;
  if (scopeInAt && scopeInAt.getTime() < wheelsInAt.getTime()) {
    return "Scope In cannot be earlier than Wheels In";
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
  return null;
}
