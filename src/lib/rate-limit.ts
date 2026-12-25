import { sql } from "drizzle-orm";
import { getDb } from "@/db";

export interface RateLimit {
  limit: number;
  windowSeconds: number;
}

export const RATE_LIMITS = {
  /** A QR lives 30 seconds; ten a minute leaves room for retries at the gate. */
  qrGenerate: { limit: 10, windowSeconds: 60 },
  /** Password checks for e-mail, password and account changes. */
  reauthenticate: { limit: 5, windowSeconds: 15 * 60 },
  checkout: { limit: 10, windowSeconds: 10 * 60 },
} satisfies Record<string, RateLimit>;

/**
 * Counts one hit and returns whether it is allowed. Fixed window, kept in
 * Postgres so the limit holds across serverless instances.
 */
export async function hitRateLimit(name: keyof typeof RATE_LIMITS, subject: string): Promise<boolean> {
  const { limit, windowSeconds } = RATE_LIMITS[name];
  const [row] = await getDb().execute<{ count: number }>(sql`
    INSERT INTO public.rate_limits AS r (key, window_start, count)
    VALUES (${`${name}:${subject}`}, now(), 1)
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN r.window_start <= now() - make_interval(secs => ${windowSeconds}) THEN 1 ELSE r.count + 1 END,
      window_start = CASE WHEN r.window_start <= now() - make_interval(secs => ${windowSeconds}) THEN now() ELSE r.window_start END
    RETURNING r.count`);
  return Number(row?.count ?? limit + 1) <= limit;
}
