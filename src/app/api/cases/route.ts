import { NextResponse } from "next/server";
import { parseStrictBody } from "@/lib/api-utils";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import {
  diffMinutes,
  formatOperationalDate,
  generateAnonymousCaseCode,
} from "@/lib/time";
import { createCaseSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  await ensureSuiteBootstrap();
  const parsed = await parseStrictBody(request, createCaseSchema);
  if (parsed.error) return parsed.error;

  const {
    roomId,
    complexityTierId,
    physicianId,
    patientClass,
    isAddOn,
    anesthesiaType,
    delayReasonId,
    scheduledBlockMinutes,
    scheduledStartOverride,
    operationalDate: dateInput,
    wheelsInAt: wheelsInInput,
  } = parsed.data;

  const [room, tier] = await Promise.all([
    prisma.room.findUnique({ where: { id: roomId } }),
    prisma.complexityTier.findUnique({ where: { id: complexityTierId } }),
  ]);

  if (!room || !room.isActive) {
    return NextResponse.json({ error: "Active room not found" }, { status: 404 });
  }
  if (!tier) {
    return NextResponse.json({ error: "Complexity tier not found" }, { status: 404 });
  }

  if (physicianId) {
    const physician = await prisma.physician.findUnique({
      where: { id: physicianId },
    });
    if (!physician) {
      return NextResponse.json({ error: "Physician not found" }, { status: 404 });
    }
  }

  if (delayReasonId) {
    const delayReason = await prisma.delayReason.findUnique({
      where: { id: delayReasonId },
    });
    if (!delayReason) {
      return NextResponse.json({ error: "Delay reason not found" }, { status: 404 });
    }
  }

  const wheelsInAt = wheelsInInput ? new Date(wheelsInInput) : new Date();
  const operationalDate = dateInput ?? formatOperationalDate(wheelsInAt);

  const existingRoomCases = await prisma.procedureCase.findMany({
    where: { roomId, operationalDate },
    orderBy: [{ wheelsInAt: "asc" }],
  });

  const alreadyActive = existingRoomCases.find((c) => c.status !== "COMPLETED");
  if (alreadyActive) {
    return NextResponse.json(
      { error: "Room already has an active case in progress" },
      { status: 409 }
    );
  }

  const isFirstCaseOfDay = existingRoomCases.length === 0;
  const allRooms = await prisma.room.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  const roomNumber = Math.max(1, allRooms.findIndex((r) => r.id === room.id) + 1);
  const caseCode = generateAnonymousCaseCode(roomNumber, existingRoomCases.length + 1);

  let turnoverMinutes: number | null = null;
  let turnoverExcludedForBreak = false;
  if (!isFirstCaseOfDay) {
    const prevCompleted = [...existingRoomCases]
      .reverse()
      .find((c) => c.status === "COMPLETED" && c.wheelsOutAt);
    const hadBreak =
      (room.breakDate === operationalDate && Boolean(room.breakStartedAt)) ||
      Boolean(prevCompleted && room.breakPrecedingCaseId === prevCompleted.id);

    if (hadBreak) {
      turnoverExcludedForBreak = true;
      turnoverMinutes = null;
    } else if (prevCompleted?.wheelsOutAt) {
      const gap = diffMinutes(prevCompleted.wheelsOutAt, wheelsInAt);
      if (gap >= 0) {
        turnoverMinutes = Math.round(gap * 10) / 10;
      }
    }
  }

  // Clear dayEndedDate and any active/pending break state when staff starts a new case
  if (
    room.dayEndedDate === operationalDate ||
    room.breakStartedAt !== null ||
    room.breakDate !== null ||
    room.breakPrecedingCaseId !== null
  ) {
    await prisma.room.update({
      where: { id: roomId },
      data: {
        dayEndedDate: room.dayEndedDate === operationalDate ? null : room.dayEndedDate,
        breakStartedAt: null,
        breakDate: null,
        breakPrecedingCaseId: null,
      },
    });
  }

  const created = await prisma.procedureCase.create({
    data: {
      caseCode,
      operationalDate,
      roomId,
      complexityTierId,
      physicianId: physicianId ?? null,
      patientClass: patientClass ?? "OUTPATIENT",
      isAddOn: isAddOn ?? false,
      anesthesiaType: anesthesiaType ?? tier.defaultAnesthesiaType ?? "MOD_SED",
      delayReasonId: delayReasonId ?? null,
      isFirstCaseOfDay,
      scheduledStartOverride: isFirstCaseOfDay ? (scheduledStartOverride ?? null) : null,
      scheduledBlockMinutes: scheduledBlockMinutes ?? tier.defaultBlockMinutes,
      wheelsInAt,
      turnoverMinutes,
      turnoverExcludedForBreak,
      status: "IN_ROOM",
    },
    include: { room: true, complexityTier: true, physician: true, delayReason: true },
  });

  return NextResponse.json(created, { status: 201 });
}
