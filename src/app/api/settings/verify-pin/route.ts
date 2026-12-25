import { NextResponse } from "next/server";
import {
  clearAdminPinCookie,
  parseStrictBody,
  setAdminPinCookie,
} from "@/lib/api-utils";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import { verifyPinSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  await ensureSuiteBootstrap();
  const parsed = await parseStrictBody(request, verifyPinSchema);
  if (parsed.error) return parsed.error;

  const settings = await prisma.suiteSettings.findUniqueOrThrow({ where: { id: 1 } });
  if (!settings.adminPin) {
    return NextResponse.json({ authorized: true, pinEnabled: false });
  }

  if (parsed.data.pin !== settings.adminPin) {
    return NextResponse.json({ error: "Incorrect PIN" }, { status: 401 });
  }

  await setAdminPinCookie(settings.adminPin);
  return NextResponse.json({ authorized: true, pinEnabled: true });
}

export async function DELETE() {
  await clearAdminPinCookie();
  return NextResponse.json({ authorized: false });
}
