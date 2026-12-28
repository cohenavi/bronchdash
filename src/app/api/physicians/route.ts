import { NextResponse } from "next/server";
import { parseStrictBody, requireAdminPin } from "@/lib/api-utils";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import { createPhysicianSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSuiteBootstrap();
  const physicians = await prisma.physician.findMany({
    orderBy: [{ name: "asc" }],
  });
  return NextResponse.json(physicians, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const denied = await requireAdminPin();
  if (denied) return denied;

  const parsed = await parseStrictBody(request, createPhysicianSchema);
  if (parsed.error) return parsed.error;

  const count = await prisma.physician.count();
  const created = await prisma.physician.create({
    data: {
      name: parsed.data.name,
      isActive: parsed.data.isActive ?? true,
      sortOrder: parsed.data.sortOrder ?? count,
    },
  });

  return NextResponse.json(created, { status: 201 });
}
