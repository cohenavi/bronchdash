import { NextResponse } from "next/server";
import { parseStrictBody } from "@/lib/api-utils";
import { prisma } from "@/lib/db";
import { diffMinutes } from "@/lib/time";
import { updateCaseSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

async function recomputeRoomDayTurnovers(roomId: string, operationalDate: string) {
  const cases = await prisma.procedureCase.findMany({
    where: { roomId, operationalDate },
    orderBy: [{ wheelsInAt: "asc" }],
  });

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
    if (curr.isFirstCaseOfDay !== isFirst || curr.turnoverMinutes !== turnoverMinutes) {
      await prisma.procedureCase.update({
        where: { id: curr.id },
        data: { isFirstCaseOfDay: isFirst, turnoverMinutes },
      });
    }
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const parsed = await parseStrictBody(request, updateCaseSchema);
  if (parsed.error) return parsed.error;

  const existing = await prisma.procedureCase.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Case not found" }, { status: 404 });
  }

  const body = parsed.data;
  const now = new Date();
  const updateData: Record<string, unknown> = {};

  // Apply complication flags if provided
  if (body.complicationPneumothorax !== undefined) {
    updateData.complicationPneumothorax = body.complicationPneumothorax;
  }
  if (body.bleedingNashvilleGrade !== undefined) {
    updateData.bleedingNashvilleGrade = body.bleedingNashvilleGrade;
  }
  if (body.sedationUnplannedIntubation !== undefined) {
    updateData.sedationUnplannedIntubation = body.sedationUnplannedIntubation;
  }
  if (body.sedationReversalAgentUsed !== undefined) {
    updateData.sedationReversalAgentUsed = body.sedationReversalAgentUsed;
  }
  if (body.unplannedEscalationAdmission !== undefined) {
    updateData.unplannedEscalationAdmission = body.unplannedEscalationAdmission;
  }

  if (body.complexityTierId !== undefined) {
    const tier = await prisma.complexityTier.findUnique({
      where: { id: body.complexityTierId },
    });
    if (!tier) {
      return NextResponse.json({ error: "Complexity tier not found" }, { status: 404 });
    }
    updateData.complexityTierId = body.complexityTierId;
  }
  if (body.physicianId !== undefined) {
    if (body.physicianId !== null) {
      const physician = await prisma.physician.findUnique({
        where: { id: body.physicianId },
      });
      if (!physician) {
        return NextResponse.json({ error: "Physician not found" }, { status: 404 });
      }
    }
    updateData.physicianId = body.physicianId;
  }
  if (body.patientClass !== undefined) {
    updateData.patientClass = body.patientClass;
  }
  if (body.isAddOn !== undefined) {
    updateData.isAddOn = body.isAddOn;
  }
  if (body.anesthesiaType !== undefined) {
    updateData.anesthesiaType = body.anesthesiaType;
  }
  if (body.delayReasonId !== undefined) {
    if (body.delayReasonId !== null) {
      const delayReason = await prisma.delayReason.findUnique({
        where: { id: body.delayReasonId },
      });
      if (!delayReason) {
        return NextResponse.json({ error: "Delay reason not found" }, { status: 404 });
      }
    }
    updateData.delayReasonId = body.delayReasonId;
  }
  if (body.scheduledBlockMinutes !== undefined) {
    updateData.scheduledBlockMinutes = body.scheduledBlockMinutes;
  }
  if (body.scheduledStartOverride !== undefined) {
    updateData.scheduledStartOverride = body.scheduledStartOverride;
  }

  let needsTurnoverRecompute = false;

  if (body.action === "PATIENT_READY") {
    if (existing.status === "COMPLETED") {
      return NextResponse.json({ error: "Case already completed" }, { status: 409 });
    }
    updateData.patientReadyAt = body.patientReadyAt
      ? new Date(body.patientReadyAt)
      : now;
  } else if (body.action === "PHYSICIAN_IN_ROOM") {
    if (existing.status === "COMPLETED") {
      return NextResponse.json({ error: "Case already completed" }, { status: 409 });
    }
    updateData.physicianInRoomAt = body.physicianInRoomAt
      ? new Date(body.physicianInRoomAt)
      : now;
  } else if (body.action === "SCOPE_IN") {
    if (existing.status !== "IN_ROOM") {
      return NextResponse.json(
        { error: "Case must be IN_ROOM to record Scope In" },
        { status: 409 }
      );
    }
    if (!existing.patientReadyAt || !existing.physicianInRoomAt) {
      return NextResponse.json(
        { error: "Record Patient Ready and Physician in Room before Scope In" },
        { status: 409 }
      );
    }
    updateData.scopeInAt = body.scopeInAt ? new Date(body.scopeInAt) : now;
    updateData.status = "SCOPE_ACTIVE";
  } else if (body.action === "SCOPE_OUT") {
    if (existing.status !== "SCOPE_ACTIVE") {
      return NextResponse.json(
        { error: "Case must be SCOPE_ACTIVE to record Scope Out" },
        { status: 409 }
      );
    }
    updateData.scopeOutAt = body.scopeOutAt ? new Date(body.scopeOutAt) : now;
    updateData.status = "SCOPE_OUT";
  } else if (body.action === "WHEELS_OUT") {
    if (existing.status === "COMPLETED") {
      return NextResponse.json({ error: "Case already completed" }, { status: 409 });
    }
    const effectiveDelayReasonId =
      updateData.delayReasonId !== undefined
        ? (updateData.delayReasonId as string | null)
        : existing.delayReasonId;
    if (existing.isFirstCaseOfDay && !effectiveDelayReasonId) {
      const [settings, delayReasonCount] = await Promise.all([
        prisma.suiteSettings.findUnique({ where: { id: 1 } }),
        prisma.delayReason.count({ where: { isActive: true } }),
      ]);
      if (settings && delayReasonCount > 0) {
        const targetHHMM =
          (updateData.scheduledStartOverride as string | null | undefined) ??
          existing.scheduledStartOverride ??
          settings.defaultFirstCaseTime;
        const [y, m, d] = existing.operationalDate.split("-").map(Number);
        const [hh, mm] = targetHHMM.split(":").map(Number);
        const deadlineMs =
          new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0).getTime() +
          settings.fcotsGraceMinutes * 60000;
        const milestoneDate =
          settings.fcotsMilestone === "SCOPE_IN"
            ? existing.scopeInAt
            : existing.wheelsInAt;
        if (milestoneDate && milestoneDate.getTime() > deadlineMs) {
          return NextResponse.json(
            { error: "Select an FCOT delay reason before completing a late first case" },
            { status: 409 }
          );
        }
      }
    }
    const wheelsOutAt = body.wheelsOutAt ? new Date(body.wheelsOutAt) : now;
    updateData.wheelsOutAt = wheelsOutAt;
    // If staff jumped directly to Wheels Out after Scope In without tapping Scope Out, close Scope Out cleanly
    if (existing.status === "SCOPE_ACTIVE" && !existing.scopeOutAt) {
      updateData.scopeOutAt = wheelsOutAt;
    }
    updateData.status = "COMPLETED";
    needsTurnoverRecompute = true;
  } else if (body.action === "UNDO_STEP") {
    if (existing.status === "COMPLETED") {
      updateData.wheelsOutAt = null;
      updateData.status = existing.scopeOutAt
        ? "SCOPE_OUT"
        : existing.scopeInAt
        ? "SCOPE_ACTIVE"
        : "IN_ROOM";
      needsTurnoverRecompute = true;
    } else if (existing.status === "SCOPE_OUT") {
      updateData.scopeOutAt = null;
      updateData.status = "SCOPE_ACTIVE";
    } else if (existing.status === "SCOPE_ACTIVE") {
      updateData.scopeInAt = null;
      updateData.status = "IN_ROOM";
    } else {
      return NextResponse.json(
        { error: "Case is at initial step; delete to undo Wheels In" },
        { status: 409 }
      );
    }
  } else if (body.action === "ADJUST_TIMES") {
    if (body.wheelsInAt !== undefined) {
      updateData.wheelsInAt = new Date(body.wheelsInAt);
      needsTurnoverRecompute = true;
    }
    if (body.patientReadyAt !== undefined) {
      updateData.patientReadyAt = body.patientReadyAt
        ? new Date(body.patientReadyAt)
        : null;
    }
    if (body.physicianInRoomAt !== undefined) {
      updateData.physicianInRoomAt = body.physicianInRoomAt
        ? new Date(body.physicianInRoomAt)
        : null;
    }
    if (body.scopeInAt !== undefined) {
      updateData.scopeInAt = body.scopeInAt ? new Date(body.scopeInAt) : null;
    }
    if (body.scopeOutAt !== undefined) {
      updateData.scopeOutAt = body.scopeOutAt ? new Date(body.scopeOutAt) : null;
    }
    if (body.wheelsOutAt !== undefined) {
      updateData.wheelsOutAt = body.wheelsOutAt ? new Date(body.wheelsOutAt) : null;
      needsTurnoverRecompute = true;
    }
  }

  // Validate chronological ordering of timestamps after merge
  const finalWheelsIn = (updateData.wheelsInAt as Date | undefined) ?? existing.wheelsInAt;
  const finalPatientReady =
    updateData.patientReadyAt !== undefined
      ? (updateData.patientReadyAt as Date | null)
      : existing.patientReadyAt;
  const finalPhysicianInRoom =
    updateData.physicianInRoomAt !== undefined
      ? (updateData.physicianInRoomAt as Date | null)
      : existing.physicianInRoomAt;
  const finalScopeIn =
    updateData.scopeInAt !== undefined
      ? (updateData.scopeInAt as Date | null)
      : existing.scopeInAt;
  const finalScopeOut =
    updateData.scopeOutAt !== undefined
      ? (updateData.scopeOutAt as Date | null)
      : existing.scopeOutAt;
  const finalWheelsOut =
    updateData.wheelsOutAt !== undefined
      ? (updateData.wheelsOutAt as Date | null)
      : existing.wheelsOutAt;

  if (finalPatientReady && finalPatientReady.getTime() < finalWheelsIn.getTime()) {
    return NextResponse.json(
      { error: "Patient Ready cannot be earlier than Wheels In" },
      { status: 400 }
    );
  }
  if (
    finalPhysicianInRoom &&
    finalPhysicianInRoom.getTime() < finalWheelsIn.getTime()
  ) {
    return NextResponse.json(
      { error: "Physician in Room cannot be earlier than Wheels In" },
      { status: 400 }
    );
  }
  if (finalScopeIn && finalScopeIn.getTime() < finalWheelsIn.getTime()) {
    return NextResponse.json(
      { error: "Scope In cannot be earlier than Wheels In" },
      { status: 400 }
    );
  }
  if (
    finalPatientReady &&
    finalScopeIn &&
    finalPatientReady.getTime() > finalScopeIn.getTime()
  ) {
    return NextResponse.json(
      { error: "Patient Ready cannot be later than Scope In" },
      { status: 400 }
    );
  }
  if (
    finalPhysicianInRoom &&
    finalScopeIn &&
    finalPhysicianInRoom.getTime() > finalScopeIn.getTime()
  ) {
    return NextResponse.json(
      { error: "Physician in Room cannot be later than Scope In" },
      { status: 400 }
    );
  }
  if (finalScopeIn && finalScopeOut && finalScopeOut.getTime() < finalScopeIn.getTime()) {
    return NextResponse.json(
      { error: "Scope Out cannot be earlier than Scope In" },
      { status: 400 }
    );
  }
  if (finalScopeOut && finalWheelsOut && finalWheelsOut.getTime() < finalScopeOut.getTime()) {
    return NextResponse.json(
      { error: "Wheels Out cannot be earlier than Scope Out" },
      { status: 400 }
    );
  }
  if (finalWheelsOut && finalWheelsOut.getTime() < finalWheelsIn.getTime()) {
    return NextResponse.json(
      { error: "Wheels Out cannot be earlier than Wheels In" },
      { status: 400 }
    );
  }

  await prisma.procedureCase.update({
    where: { id },
    data: updateData,
  });

  if (needsTurnoverRecompute) {
    await recomputeRoomDayTurnovers(existing.roomId, existing.operationalDate);
  }

  const updated = await prisma.procedureCase.findUniqueOrThrow({
    where: { id },
    include: { room: true, complexityTier: true, physician: true, delayReason: true },
  });

  return NextResponse.json(updated);
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const existing = await prisma.procedureCase.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Case not found" }, { status: 404 });
  }

  await prisma.procedureCase.delete({ where: { id } });
  await recomputeRoomDayTurnovers(existing.roomId, existing.operationalDate);

  return NextResponse.json({ deleted: true, id });
}
