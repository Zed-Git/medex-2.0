// Server-only Admin session: a signed, HttpOnly cookie set after a correct PIN.
// Needs ADMIN_SESSION_SECRET (at least 32 characters). Without it every check fails.
import { createHmac, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";

const COOKIE_NAME = "medex_admin_session";
const MAX_AGE_SECONDS = 12 * 60 * 60;
const MIN_SECRET_LENGTH = 32;

function getSecret(): string | null {
  const secret = process.env.ADMIN_SESSION_SECRET?.trim() ?? "";
  return secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

function sign(expires: string, secret: string): string {
  return createHmac("sha256", secret).update(`admin:${expires}`).digest("base64url");
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/api",
    maxAge,
  };
}

/** Adds the session cookie to the response. Returns false if the secret is not configured. */
export function setAdminSessionCookie(res: NextResponse): boolean {
  const secret = getSecret();
  if (!secret) return false;
  const expires = String(Date.now() + MAX_AGE_SECONDS * 1000);
  res.cookies.set(
    COOKIE_NAME,
    `${expires}.${sign(expires, secret)}`,
    cookieOptions(MAX_AGE_SECONDS),
  );
  return true;
}

export function clearAdminSessionCookie(res: NextResponse): void {
  res.cookies.set(COOKIE_NAME, "", cookieOptions(0));
}

function hasValidSession(req: Request, secret: string): boolean {
  const prefix = `${COOKIE_NAME}=`;
  const value = (req.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
  if (!value) return false;

  const [expires, signature] = value.split(".");
  if (!expires || !signature || !(Number(expires) > Date.now())) return false;

  const given = Buffer.from(signature);
  const expected = Buffer.from(sign(expires, secret));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Returns the refusal to send back, or null when the request has a valid Admin session. */
export function requireAdminSession(req: Request): NextResponse | null {
  const secret = getSecret();
  if (!secret) {
    return NextResponse.json({ error: "session_not_configured" }, { status: 503 });
  }
  if (!hasValidSession(req, secret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}
