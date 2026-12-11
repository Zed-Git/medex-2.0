// src/app/api/send-email/route.ts
//
// Disabled: nothing in the app calls this route, and it let anyone send MedExNews
// e-mails. All app e-mails are sent directly through `@/lib/email-service`.

import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    { success: false, error: "This endpoint is disabled." },
    { status: 410 },
  );
}
