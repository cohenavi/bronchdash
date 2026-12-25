import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const existing = await prisma.cancellationEvent.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Cancellation not found" }, { status: 404 });
  }
  await prisma.cancellationEvent.delete({ where: { id } });
  return NextResponse.json({ deleted: true, id });
}
