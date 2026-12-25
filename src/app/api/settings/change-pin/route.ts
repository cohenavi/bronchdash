import { NextResponse } from "next/server";
import { parseStrictBody, setAdminPinCookie } from "@/lib/api-utils";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import { changePinSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  await ensureSuiteBootstrap();
  const parsed = await parseStrictBody(request, changePinSchema);
  if (parsed.error) return parsed.error;

  const { currentPin, newPin } = parsed.data;
  const settings = await prisma.suiteSettings.findUniqueOrThrow({ where: { id: 1 } });

  if (!settings.adminPin) {
    return NextResponse.json(
      { error: "PIN lock is currently disabled in Admin Settings" },
      { status: 400 }
    );
  }

  if (currentPin !== settings.adminPin) {
    return NextResponse.json(
      { error: "Current PIN is incorrect" },
      { status: 401 }
    );
  }

  await prisma.suiteSettings.update({
    where: { id: 1 },
    data: { adminPin: newPin },
  });

  await setAdminPinCookie(newPin);
  return NextResponse.json({ ok: true, pinEnabled: true });
}
