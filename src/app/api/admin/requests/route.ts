// Admin only: the list of patient requests, read on the server (service role).
// Replaces the direct browser read of patient_requests in the Admin page.

import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/admin-session";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(req: Request) {
  const denied = requireAdminSession(req);
  if (denied) {
    denied.headers.set("Cache-Control", "no-store");
    return denied;
  }

  try {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("patient_requests")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("[admin/requests] Read error:", error);
      return NextResponse.json(
        { error: "Could not load requests." },
        { status: 500, headers: NO_STORE },
      );
    }

    return NextResponse.json({ requests: data ?? [] }, { headers: NO_STORE });
  } catch (err) {
    console.error("[admin/requests] Unexpected error:", err);
    return NextResponse.json(
      { error: "Could not load requests." },
      { status: 500, headers: NO_STORE },
    );
  }
}
