import { NextResponse } from "next/server";
import { parseStrictBody, requireAdminPin } from "@/lib/api-utils";
import { prisma } from "@/lib/db";
import { updateRoomSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdminPin();
  if (denied) return denied;

  const { id } = await context.params;
  const parsed = await parseStrictBody(request, updateRoomSchema);
  if (parsed.error) return parsed.error;

  const existing = await prisma.room.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  const updated = await prisma.room.update({
    where: { id },
    data: parsed.data,
  });

  return NextResponse.json(updated);
}
