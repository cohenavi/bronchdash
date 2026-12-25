import { NextResponse } from "next/server";
import { parseStrictBody, requireAdminPin } from "@/lib/api-utils";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import { createRoomSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSuiteBootstrap();
  const rooms = await prisma.room.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return NextResponse.json(rooms);
}

export async function POST(request: Request) {
  const denied = await requireAdminPin();
  if (denied) return denied;

  const parsed = await parseStrictBody(request, createRoomSchema);
  if (parsed.error) return parsed.error;

  const count = await prisma.room.count();
  const room = await prisma.room.create({
    data: {
      name: parsed.data.name,
      isActive: parsed.data.isActive ?? true,
      sortOrder: parsed.data.sortOrder ?? count,
    },
  });

  return NextResponse.json(room, { status: 201 });
}
