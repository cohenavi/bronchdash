import { NextResponse } from "next/server";
import { parseStrictBody, requireAdminPin } from "@/lib/api-utils";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import { createCancellationReasonSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSuiteBootstrap();
  const reasons = await prisma.cancellationReason.findMany({
    orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
  });
  return NextResponse.json(reasons);
}

export async function POST(request: Request) {
  const denied = await requireAdminPin();
  if (denied) return denied;

  const parsed = await parseStrictBody(request, createCancellationReasonSchema);
  if (parsed.error) return parsed.error;

  const count = await prisma.cancellationReason.count();
  const reason = await prisma.cancellationReason.create({
    data: {
      label: parsed.data.label,
      isActive: parsed.data.isActive ?? true,
      sortOrder: parsed.data.sortOrder ?? count,
    },
  });

  return NextResponse.json(reason, { status: 201 });
}
