import { appUrl } from "@/lib/app-url";
import { startCheckout } from "@/lib/billing/checkout";
import { isPlanKey, priceIdFor } from "@/lib/billing/plans";
import { hasAllConsents } from "@/lib/legal/consents";
import { toLocale } from "@/i18n/config";
import { hitRateLimit } from "@/lib/rate-limit";
import { getAuthenticatedUser } from "@/lib/supabase/server";

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return Response.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });
  }

  const body = (await request.json().catch(() => null)) as { plan?: unknown; locale?: unknown } | null;
  const plan = body?.plan;
  if (!isPlanKey(plan)) {
    return Response.json({ error: "invalid_plan" }, { status: 400, headers: NO_STORE });
  }

  const priceId = priceIdFor(plan);
  if (!priceId || !process.env.STRIPE_SECRET_KEY) {
    console.error(`[checkout] Stripe is not configured for plan "${plan}"`);
    return Response.json({ error: "billing_not_configured" }, { status: 503, headers: NO_STORE });
  }

  // The distance sales contract (and KVKK/health consent) precedes any sale.
  if (!(await hasAllConsents(user.id))) {
    return Response.json({ error: "consents_required" }, { status: 403, headers: NO_STORE });
  }

  if (!(await hitRateLimit("checkout", user.id))) {
    return Response.json({ error: "rate_limited" }, { status: 429, headers: NO_STORE });
  }

  try {
    const result = await startCheckout({ user, priceId, appUrl: appUrl(request), locale: toLocale(body?.locale) });
    if (!result.ok) {
      const status = result.error === "already_subscribed" ? 409 : 404;
      return Response.json({ error: result.error }, { status, headers: NO_STORE });
    }
    return Response.json({ url: result.url }, { headers: NO_STORE });
  } catch (err) {
    console.error("[checkout] failed to create session:", err);
    return Response.json({ error: "checkout_failed" }, { status: 502, headers: NO_STORE });
  }
}
