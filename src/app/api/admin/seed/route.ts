import { NextResponse } from "next/server";
import { requireAdminPin } from "@/lib/api-utils";
import { prisma } from "@/lib/db";
import { seedDemoDatabase } from "@/lib/seed-data";

export const dynamic = "force-dynamic";

export async function POST() {
  const denied = await requireAdminPin();
  if (denied) return denied;

  const summary = await seedDemoDatabase(prisma, new Date());
  return NextResponse.json({
    ok: true,
    summary,
  });
}
