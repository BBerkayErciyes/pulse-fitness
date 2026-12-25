import { CRON_HEADERS, refuseCron } from "@/lib/cron-auth";
import { runMaintenance } from "@/lib/maintenance";

/**
 * Daily housekeeping, called by the Supabase pg_cron job `pulse-maintenance`
 * (drizzle/0012). Safe to call at any time and repeatedly.
 */
export async function POST(request: Request) {
  const refusal = refuseCron(request);
  if (refusal) return refusal;
  const result = await runMaintenance();
  console.info("[maintenance]", JSON.stringify(result));
  return Response.json(result, { status: result.failed > 0 ? 207 : 200, headers: CRON_HEADERS });
}
