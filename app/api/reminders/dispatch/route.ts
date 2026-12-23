import { NextResponse } from "next/server";
import { API_ROUTES, RATE_LIMIT } from "@/constants";
import { assertRateLimit } from "@/lib/rate-limit";
import { dispatchDueWarrantyReminders } from "@/lib/reminders";

export async function POST(request: Request) {
  assertRateLimit(API_ROUTES.REMINDERS_DISPATCH, RATE_LIMIT.SENSITIVE_MAX);
  const secret = process.env.REMINDERS_CRON_SECRET || process.env.BETTER_AUTH_SECRET;
  const provided = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || provided !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await dispatchDueWarrantyReminders();
  return NextResponse.json({ ok: true, dispatchedAt: new Date().toISOString() });
}
