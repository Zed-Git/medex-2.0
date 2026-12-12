// Server-only secret token for the private report links (/success and /pay).
// token = HMAC-SHA256(REPORT_LINK_SECRET, "report-link:v1:<request id>").
// Needs REPORT_LINK_SECRET (at least 32 characters). Without it every check fails.
import { createHmac, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";

const MIN_SECRET_LENGTH = 32;
/** Plain positive integer only, so one request has exactly one spelling of its ID. */
const REQUEST_ID_PATTERN = /^[1-9]\d{0,15}$/;

function getSecret(): string | null {
  const secret = process.env.REPORT_LINK_SECRET?.trim() ?? "";
  return secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

function sign(requestId: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`report-link:v1:${requestId}`)
    .digest("base64url");
}

/**
 * Query string for a report link: `id=<id>&t=<token>`.
 * Returns null if the secret is not configured or the ID is not a plain number.
 */
export function buildReportLinkQuery(requestId: string | number): string | null {
  const secret = getSecret();
  const id = String(requestId);
  if (!secret || !REQUEST_ID_PATTERN.test(id)) return null;
  return `id=${id}&t=${sign(id, secret)}`;
}

/** Returns the refusal to send back, or null when the token belongs to this request ID. */
export function requireReportToken(
  requestId: unknown,
  token: unknown,
): NextResponse | null {
  const secret = getSecret();
  if (!secret) {
    console.error("[report-link] REPORT_LINK_SECRET is missing or too short.");
    return NextResponse.json({ error: "report_link_not_configured" }, { status: 503 });
  }

  const id =
    typeof requestId === "string" || typeof requestId === "number"
      ? String(requestId)
      : "";
  if (REQUEST_ID_PATTERN.test(id) && typeof token === "string") {
    const given = Buffer.from(token);
    const expected = Buffer.from(sign(id, secret));
    if (given.length === expected.length && timingSafeEqual(given, expected)) {
      return null;
    }
  }
  return NextResponse.json({ error: "invalid_report_link" }, { status: 403 });
}
