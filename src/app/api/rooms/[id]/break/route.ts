import { NextResponse } from "next/server";
import { parseStrictBody } from "@/lib/api-utils";
import { prisma } from "@/lib/db";
import { formatOperationalDate } from "@/lib/time";
import { roomBreakSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const parsed = await parseStrictBody(request, roomBreakSchema);
  if (parsed.error) return parsed.error;

  const room = await prisma.room.findUnique({ where: { id } });
  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  const now = new Date();
  const operationalDate =
    parsed.data.operationalDate ?? formatOperationalDate(now);

  if (parsed.data.endBreak) {
    // End active break banner, but preserve breakPrecedingCaseId so the next
    // Wheels In after this break still excludes the break gap from turnover.
    const updated = await prisma.room.update({
      where: { id },
      data: {
        breakStartedAt: null,
        breakDate: null,
      },
    });
    return NextResponse.json(updated);
  }

  const lastCompleted = await prisma.procedureCase.findFirst({
    where: { roomId: id, operationalDate, status: "COMPLETED" },
    orderBy: [{ wheelsOutAt: "desc" }, { wheelsInAt: "desc" }],
  });

  const updated = await prisma.room.update({
    where: { id },
    data: {
      breakStartedAt: now,
      breakDate: operationalDate,
      breakPrecedingCaseId: lastCompleted?.id ?? null,
      dayEndedDate: room.dayEndedDate === operationalDate ? null : room.dayEndedDate,
    },
  });

  return NextResponse.json(updated);
}
