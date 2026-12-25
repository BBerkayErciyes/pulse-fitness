import { createHash, timingSafeEqual } from "node:crypto";

const digest = (value: string) => createHash("sha256").update(value).digest();
export const CRON_HEADERS = { "Cache-Control": "no-store" };

/** Null when the caller holds CRON_SECRET, otherwise the response to send. */
export function refuseCron(request: Request): Response | null {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("[cron] CRON_SECRET is not set");
    return Response.json({ error: "not_configured" }, { status: 503, headers: CRON_HEADERS });
  }
  const provided = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!provided || !timingSafeEqual(digest(provided), digest(secret))) {
    return Response.json({ error: "unauthorized" }, { status: 401, headers: CRON_HEADERS });
  }
  return null;
}
