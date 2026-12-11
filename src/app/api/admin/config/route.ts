// Admin only: reads and writes the site_config rows that the Admin page edits.
// Replaces the direct browser reads and upserts of site_config in the Admin page.
// Only the six keys below are allowed.

import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/admin-session";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

const ALLOWED_KEYS = [
  "pricing",
  "hero_content",
  "clinical_news",
  "footer_links",
  "about_page",
  "legal_pages",
] as const;

type ConfigKey = (typeof ALLOWED_KEYS)[number];

const MAX_BODY_BYTES = 1_000_000; // about 1 MB
const NO_STORE = { "Cache-Control": "no-store" };

function isAllowedKey(key: unknown): key is ConfigKey {
  return typeof key === "string" && (ALLOWED_KEYS as readonly string[]).includes(key);
}

function deny(denied: NextResponse): NextResponse {
  denied.headers.set("Cache-Control", "no-store");
  return denied;
}

export async function GET(req: Request) {
  const denied = requireAdminSession(req);
  if (denied) return deny(denied);

  const keyParam = new URL(req.url).searchParams.get("key");
  if (keyParam !== null && !isAllowedKey(keyParam)) {
    return NextResponse.json(
      { error: "Invalid key" },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const admin = getSupabaseAdmin();
    const keys: readonly ConfigKey[] = keyParam ? [keyParam as ConfigKey] : ALLOWED_KEYS;
    const { data, error } = await admin
      .from("site_config")
      .select("key, value")
      .in("key", [...keys]);

    if (error) {
      console.error("[admin/config] Read error:", error);
      return NextResponse.json(
        { error: "Could not load settings." },
        { status: 500, headers: NO_STORE },
      );
    }

    const found: Record<string, unknown> = {};
    for (const row of data ?? []) {
      found[(row as { key: string }).key] = (row as { value: unknown }).value ?? null;
    }

    if (keyParam) {
      return NextResponse.json(
        { key: keyParam, value: found[keyParam] ?? null },
        { headers: NO_STORE },
      );
    }

    const config: Record<string, unknown> = {};
    for (const key of ALLOWED_KEYS) config[key] = found[key] ?? null;
    return NextResponse.json({ config }, { headers: NO_STORE });
  } catch (err) {
    console.error("[admin/config] Unexpected read error:", err);
    return NextResponse.json(
      { error: "Could not load settings." },
      { status: 500, headers: NO_STORE },
    );
  }
}

export async function PUT(req: Request) {
  const denied = requireAdminSession(req);
  if (denied) return deny(denied);

  let text: string;
  try {
    text = await req.text();
  } catch {
    return NextResponse.json(
      { error: "Invalid body" },
      { status: 400, headers: NO_STORE },
    );
  }

  if (Buffer.byteLength(text, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: "Body too large" },
      { status: 413, headers: NO_STORE },
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON" },
      { status: 400, headers: NO_STORE },
    );
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Invalid body" },
      { status: 400, headers: NO_STORE },
    );
  }

  const { key, value } = body as { key?: unknown; value?: unknown };

  if (!isAllowedKey(key)) {
    return NextResponse.json(
      { error: "Invalid key" },
      { status: 400, headers: NO_STORE },
    );
  }

  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return NextResponse.json(
      { error: "Value must be a JSON object" },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const admin = getSupabaseAdmin();
    const { error } = await admin
      .from("site_config")
      .upsert({ key, value }, { onConflict: "key" });

    if (error) {
      console.error("[admin/config] Save error:", error);
      return NextResponse.json(
        { error: error.message || "Could not save settings." },
        { status: 500, headers: NO_STORE },
      );
    }

    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (err) {
    console.error("[admin/config] Unexpected save error:", err);
    return NextResponse.json(
      { error: "Could not save settings." },
      { status: 500, headers: NO_STORE },
    );
  }
}
