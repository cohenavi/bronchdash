import { NextResponse } from "next/server";
import { parseStrictBody, requireAdminPin } from "@/lib/api-utils";
import { prisma } from "@/lib/db";
import { updateCancellationReasonSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdminPin();
  if (denied) return denied;

  const { id } = await context.params;
  const parsed = await parseStrictBody(request, updateCancellationReasonSchema);
  if (parsed.error) return parsed.error;

  const existing = await prisma.cancellationReason.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json(
      { error: "Cancellation reason not found" },
      { status: 404 }
    );
  }

  const updated = await prisma.cancellationReason.update({
    where: { id },
    data: parsed.data,
  });

  return NextResponse.json(updated);
}
