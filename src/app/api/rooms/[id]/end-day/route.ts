import { NextResponse } from "next/server";
import { parseStrictBody } from "@/lib/api-utils";
import { prisma } from "@/lib/db";
import { formatOperationalDate } from "@/lib/time";
import { endRoomDaySchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const parsed = await parseStrictBody(request, endRoomDaySchema);
  if (parsed.error) return parsed.error;

  const room = await prisma.room.findUnique({ where: { id } });
  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  const operationalDate =
    parsed.data.operationalDate ?? formatOperationalDate(new Date());
  const updated = await prisma.room.update({
    where: { id },
    data: {
      dayEndedDate: parsed.data.reopen ? null : operationalDate,
      ...(parsed.data.reopen
        ? {}
        : {
            breakStartedAt: null,
            breakDate: null,
            breakPrecedingCaseId: null,
          }),
    },
  });

  return NextResponse.json(updated);
}
