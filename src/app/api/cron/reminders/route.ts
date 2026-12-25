import { CRON_HEADERS, refuseCron } from "@/lib/cron-auth";
import { isEmailConfigured } from "@/lib/email/resend";
import { runReminders } from "@/lib/reminders/run";

/**
 * Daily subscription reminders. Called by the Supabase pg_cron job
 * `pulse-subscription-reminders` (drizzle/0009) through pg_net:
 *
 *   POST /api/cron/reminders            Authorization: Bearer <CRON_SECRET>
 *   POST /api/cron/reminders?dry_run=1  lists who would be e-mailed, sends nothing
 *
 * Safe to call repeatedly: each reminder is claimed in subscription_reminders
 * before sending, so it goes out at most once per billing period.
 */

export async function POST(request: Request) {
  const refusal = refuseCron(request);
  if (refusal) return refusal;

  const dryRun = new URL(request.url).searchParams.get("dry_run") === "1";
  if (!dryRun && !isEmailConfigured()) {
    console.error("[reminders] RESEND_API_KEY / EMAIL_FROM_ADDRESS are not set");
    return Response.json({ error: "email_not_configured" }, { status: 503, headers: CRON_HEADERS });
  }

  const appUrl = (process.env.APP_URL ?? new URL(request.url).origin).replace(/\/$/, "");
  const result = await runReminders({ dryRun, appUrl });
  console.info(
    `[reminders] ${dryRun ? "dry run" : "run"}: ${result.candidates} due, ${result.sent} sent, ${result.skipped} skipped, ${result.failed} failed`,
  );
  return Response.json(result, { status: result.failed > 0 ? 207 : 200, headers: CRON_HEADERS });
}
