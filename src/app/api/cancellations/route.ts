import { NextResponse } from "next/server";
import { parseStrictBody } from "@/lib/api-utils";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import { formatOperationalDate } from "@/lib/time";
import { createCancellationSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  await ensureSuiteBootstrap();
  const parsed = await parseStrictBody(request, createCancellationSchema);
  if (parsed.error) return parsed.error;

  const { reasonId, complexityTierId, operationalDate } = parsed.data;

  const reason = await prisma.cancellationReason.findUnique({
    where: { id: reasonId },
  });
  if (!reason) {
    return NextResponse.json(
      { error: "Cancellation reason not found" },
      { status: 404 }
    );
  }

  if (complexityTierId) {
    const tier = await prisma.complexityTier.findUnique({
      where: { id: complexityTierId },
    });
    if (!tier) {
      return NextResponse.json(
        { error: "Complexity tier not found" },
        { status: 404 }
      );
    }
  }

  const created = await prisma.cancellationEvent.create({
    data: {
      operationalDate: operationalDate ?? formatOperationalDate(new Date()),
      reasonId,
      complexityTierId: complexityTierId ?? null,
    },
    include: { reason: true, complexityTier: true },
  });

  return NextResponse.json(created, { status: 201 });
}
