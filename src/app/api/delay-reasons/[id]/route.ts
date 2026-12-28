import { NextResponse } from "next/server";
import { parseStrictBody, requireAdminPin } from "@/lib/api-utils";
import { prisma } from "@/lib/db";
import { updateDelayReasonSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdminPin();
  if (denied) return denied;

  const { id } = await context.params;
  const parsed = await parseStrictBody(request, updateDelayReasonSchema);
  if (parsed.error) return parsed.error;

  const existing = await prisma.delayReason.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Delay reason not found" }, { status: 404 });
  }

  const updated = await prisma.delayReason.update({
    where: { id },
    data: parsed.data,
  });

  return NextResponse.json(updated);
}
