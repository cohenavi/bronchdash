import { NextResponse } from "next/server";
import { parseStrictBody, requireAdminPin } from "@/lib/api-utils";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import { createDelayReasonSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSuiteBootstrap();
  const reasons = await prisma.delayReason.findMany({
    orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
  });
  return NextResponse.json(reasons, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const denied = await requireAdminPin();
  if (denied) return denied;

  const parsed = await parseStrictBody(request, createDelayReasonSchema);
  if (parsed.error) return parsed.error;

  const count = await prisma.delayReason.count();
  const created = await prisma.delayReason.create({
    data: {
      label: parsed.data.label,
      category: parsed.data.category ?? "BOTH",
      isActive: parsed.data.isActive ?? true,
      sortOrder: parsed.data.sortOrder ?? count,
    },
  });

  return NextResponse.json(created, { status: 201 });
}
