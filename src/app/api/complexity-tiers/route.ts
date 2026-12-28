import { NextResponse } from "next/server";
import { parseStrictBody, requireAdminPin } from "@/lib/api-utils";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import { createComplexityTierSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSuiteBootstrap();
  const tiers = await prisma.complexityTier.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return NextResponse.json(tiers);
}

export async function POST(request: Request) {
  const denied = await requireAdminPin();
  if (denied) return denied;

  const parsed = await parseStrictBody(request, createComplexityTierSchema);
  if (parsed.error) return parsed.error;

  const count = await prisma.complexityTier.count();
  const tier = await prisma.complexityTier.create({
    data: {
      name: parsed.data.name,
      defaultBlockMinutes: parsed.data.defaultBlockMinutes,
      defaultAnesthesiaType: parsed.data.defaultAnesthesiaType ?? "MOD_SED",
      colorHex: parsed.data.colorHex,
      isActive: parsed.data.isActive ?? true,
      sortOrder: parsed.data.sortOrder ?? count,
    },
  });

  return NextResponse.json(tier, { status: 201 });
}
