// Patient report data for /success and /pay. Needs the secret link token.
// Replaces the direct browser reads of patient_requests (read here with the service role).

import { NextResponse } from "next/server";
import { requireReportToken } from "@/lib/report-link";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  let body: { id?: unknown; t?: unknown };
  try {
    const raw: unknown = await request.json();
    body = typeof raw === "object" && raw !== null ? raw : {};
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400, headers: NO_STORE });
  }

  const denied = requireReportToken(body.id, body.t);
  if (denied) {
    denied.headers.set("Cache-Control", "no-store");
    return denied;
  }

  try {
    const admin = getSupabaseAdmin();
    // `*` on purpose: some projects have no `price` column, and naming it would fail the query.
    const { data, error } = await admin
      .from("patient_requests")
      .select("*")
      .eq("id", Number(body.id))
      .single();

    if (error || !data) {
      console.error("[report] Read error:", error);
      return NextResponse.json(
        { error: "Could not load this report." },
        { status: 404, headers: NO_STORE },
      );
    }

    // Only the fields the two pages show. The full PDF link is sent only after payment.
    return NextResponse.json(
      {
        request: {
          id: data.id,
          patient_name: data.patient_name,
          patient_email: data.patient_email,
          status: data.status,
          price: data.price,
          analysis_preview_url: data.analysis_preview_url,
          analysis_pdf_url: data.status === "paid" ? data.analysis_pdf_url : null,
        },
      },
      { headers: NO_STORE },
    );
  } catch (err) {
    console.error("[report] Unexpected error:", err);
    return NextResponse.json(
      { error: "Could not load this report." },
      { status: 500, headers: NO_STORE },
    );
  }
}
