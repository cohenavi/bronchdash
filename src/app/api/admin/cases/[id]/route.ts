import { NextResponse } from "next/server";
import { parseStrictBody, requireAdminPin } from "@/lib/api-utils";
import {
  recomputeRoomDayCases,
  validateChronologicalTimestamps,
} from "@/lib/case-recompute";
import { prisma } from "@/lib/db";
import { adminUpdateCaseSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdminPin();
  if (denied) return denied;

  const { id } = await context.params;
  const parsed = await parseStrictBody(request, adminUpdateCaseSchema);
  if (parsed.error) return parsed.error;

  const existing = await prisma.procedureCase.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Case not found" }, { status: 404 });
  }

  const body = parsed.data;

  if (body.roomId) {
    const room = await prisma.room.findUnique({ where: { id: body.roomId } });
    if (!room) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }
  }
  if (body.complexityTierId) {
    const tier = await prisma.complexityTier.findUnique({
      where: { id: body.complexityTierId },
    });
    if (!tier) {
      return NextResponse.json({ error: "Complexity tier not found" }, { status: 404 });
    }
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

  const finalWheelsIn = body.wheelsInAt ? new Date(body.wheelsInAt) : existing.wheelsInAt;
  const finalPatientReady =
    body.patientReadyAt !== undefined
      ? body.patientReadyAt
        ? new Date(body.patientReadyAt)
        : null
      : existing.patientReadyAt;
  const finalPhysicianInRoom =
    body.physicianInRoomAt !== undefined
      ? body.physicianInRoomAt
        ? new Date(body.physicianInRoomAt)
        : null
      : existing.physicianInRoomAt;
  const finalScopeIn =
    body.scopeInAt !== undefined
      ? body.scopeInAt
        ? new Date(body.scopeInAt)
        : null
      : existing.scopeInAt;
  const finalScopeOut =
    body.scopeOutAt !== undefined
      ? body.scopeOutAt
        ? new Date(body.scopeOutAt)
        : null
      : existing.scopeOutAt;
  const finalWheelsOut =
    body.wheelsOutAt !== undefined
      ? body.wheelsOutAt
        ? new Date(body.wheelsOutAt)
        : null
      : existing.wheelsOutAt;

  const tsError = validateChronologicalTimestamps({
    wheelsInAt: finalWheelsIn,
    patientReadyAt: finalPatientReady,
    physicianInRoomAt: finalPhysicianInRoom,
    scopeInAt: finalScopeIn,
    scopeOutAt: finalScopeOut,
    wheelsOutAt: finalWheelsOut,
  });
  if (tsError) {
    return NextResponse.json({ error: tsError }, { status: 400 });
  }

  const finalStatus =
    body.status ??
    (finalWheelsOut
      ? "COMPLETED"
      : finalScopeOut
      ? "SCOPE_OUT"
      : finalScopeIn
      ? "SCOPE_ACTIVE"
      : "IN_ROOM");

  if (finalStatus === "COMPLETED" && !finalWheelsOut) {
    return NextResponse.json(
      { error: "Completed cases require a Wheels Out timestamp" },
      { status: 400 }
    );
  }

  const nextRoomId = body.roomId ?? existing.roomId;
  const nextDate = body.operationalDate ?? existing.operationalDate;
  const movedBucket =
    nextRoomId !== existing.roomId || nextDate !== existing.operationalDate;

  await prisma.procedureCase.update({
    where: { id },
    data: {
      operationalDate: nextDate,
      roomId: nextRoomId,
      complexityTierId: body.complexityTierId ?? existing.complexityTierId,
      physicianId:
        body.physicianId !== undefined ? body.physicianId : existing.physicianId,
      patientClass: body.patientClass ?? existing.patientClass,
      isAddOn: body.isAddOn ?? existing.isAddOn,
      anesthesiaType: body.anesthesiaType ?? existing.anesthesiaType,
      delayReasonId:
        body.delayReasonId !== undefined
          ? body.delayReasonId
          : existing.delayReasonId,
      scheduledBlockMinutes:
        body.scheduledBlockMinutes ?? existing.scheduledBlockMinutes,
      scheduledStartOverride:
        body.scheduledStartOverride !== undefined
          ? body.scheduledStartOverride
          : existing.scheduledStartOverride,
      wheelsInAt: finalWheelsIn,
      patientReadyAt: finalPatientReady,
      physicianInRoomAt: finalPhysicianInRoom,
      scopeInAt: finalScopeIn,
      scopeOutAt: finalScopeOut,
      wheelsOutAt: finalWheelsOut,
      status: finalStatus,
      complicationPneumothorax:
        body.complicationPneumothorax ?? existing.complicationPneumothorax,
      bleedingNashvilleGrade:
        body.bleedingNashvilleGrade !== undefined
          ? body.bleedingNashvilleGrade
          : existing.bleedingNashvilleGrade,
      sedationUnplannedIntubation:
        body.sedationUnplannedIntubation ?? existing.sedationUnplannedIntubation,
      sedationReversalAgentUsed:
        body.sedationReversalAgentUsed ?? existing.sedationReversalAgentUsed,
      unplannedEscalationAdmission:
        body.unplannedEscalationAdmission ??
        existing.unplannedEscalationAdmission,
    },
  });

  if (movedBucket) {
    await recomputeRoomDayCases(existing.roomId, existing.operationalDate, true);
    await recomputeRoomDayCases(nextRoomId, nextDate, true);
  } else {
    await recomputeRoomDayCases(nextRoomId, nextDate, false);
  }

  const hydrated = await prisma.procedureCase.findUniqueOrThrow({
    where: { id },
    include: { room: true, complexityTier: true, physician: true, delayReason: true },
  });

  return NextResponse.json(hydrated);
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdminPin();
  if (denied) return denied;

  const { id } = await context.params;
  const existing = await prisma.procedureCase.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Case not found" }, { status: 404 });
  }

  await prisma.procedureCase.delete({ where: { id } });
  await recomputeRoomDayCases(existing.roomId, existing.operationalDate, true);

  return NextResponse.json({ deleted: true, id });
}
