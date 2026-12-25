import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ZodError, ZodSchema } from "zod";
import { ensureSuiteBootstrap, prisma } from "./db";

const PIN_COOKIE_NAME = "bronchdash_admin_session";
const SECRET_SALT = "bronchdash-local-pin-v1";

function signPinToken(pin: string): string {
  return crypto
    .createHmac("sha256", SECRET_SALT)
    .update(`pin:${pin}`)
    .digest("hex");
}

export async function isAdminAuthorized(): Promise<{
  authorized: boolean;
  pinEnabled: boolean;
}> {
  await ensureSuiteBootstrap();
  const settings = await prisma.suiteSettings.findUnique({ where: { id: 1 } });
  const pin = settings?.adminPin ?? null;
  if (!pin) {
    return { authorized: true, pinEnabled: false };
  }
  const cookieStore = await cookies();
  const token = cookieStore.get(PIN_COOKIE_NAME)?.value;
  const expected = signPinToken(pin);
  const authorized =
    typeof token === "string" &&
    token.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
  return { authorized, pinEnabled: true };
}

export async function requireAdminPin(): Promise<NextResponse | null> {
  const { authorized } = await isAdminAuthorized();
  if (!authorized) {
    return NextResponse.json(
      { error: "Admin PIN required. Please unlock Settings first." },
      { status: 401 }
    );
  }
  return null;
}

export async function setAdminPinCookie(pin: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(PIN_COOKIE_NAME, signPinToken(pin), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8, // 8 hours (one shift)
  });
}

export async function clearAdminPinCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(PIN_COOKIE_NAME);
}

export async function parseStrictBody<T>(
  request: Request,
  schema: ZodSchema<T>
): Promise<{ data: T; error: null } | { data: null; error: NextResponse }> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return {
      data: null,
      error: NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 }),
    };
  }

  try {
    const data = schema.parse(raw);
    return { data, error: null };
  } catch (err) {
    if (err instanceof ZodError) {
      return {
        data: null,
        error: NextResponse.json(
          {
            error: "Validation failed",
            details: err.issues.map((i) => ({
              path: i.path.join("."),
              message: i.message,
            })),
          },
          { status: 400 }
        ),
      };
    }
    return {
      data: null,
      error: NextResponse.json({ error: "Validation error" }, { status: 400 }),
    };
  }
}
