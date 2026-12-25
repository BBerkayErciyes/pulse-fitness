import Stripe from "stripe";
import { getDb } from "@/db";
import { lockSubscription } from "@/db/locks";
import { getStripe } from "@/lib/stripe";
import { syncStripeSubscription } from "./stripe-sync";

export type ActionResult = { ok: true; message: string } | { ok: false; message: string };

/**
 * Stripe stays the source of truth: change the subscription there and
 * immediately sync our row from the object Stripe returns, so the UI reflects
 * it without waiting for the webhook. The webhook then arrives with the same
 * state and changes nothing. The lock covers both steps, so a concurrent
 * webhook cannot store an older snapshot. Returns null on full success.
 */
export async function applySubscriptionChange(
  run: (stripe: Stripe) => Promise<Stripe.Subscription>,
  stripeSubscriptionId: string,
): Promise<ActionResult | null> {
  let changedInStripe = false;
  try {
    await getDb().transaction(async (tx) => {
      await lockSubscription(tx, stripeSubscriptionId);
      const sub = await run(getStripe());
      changedInStripe = true;
      await syncStripeSubscription(tx, sub);
    });
    return null;
  } catch (err) {
    console.error(`[subscriptions] change on ${stripeSubscriptionId} failed:`, err instanceof Error ? err.message : err);
    if (changedInStripe) {
      // The change is done in Stripe; the webhook will bring our row in line.
      return { ok: true, message: "İşlem Stripe'ta yapıldı; birkaç saniye içinde güncellenecek." };
    }
    if (err instanceof Stripe.errors.StripeInvalidRequestError) {
      return { ok: false, message: "Stripe bu işlemi reddetti. Abonelik Stripe'ta zaten sonlanmış olabilir." };
    }
    return { ok: false, message: "Ödeme sistemine ulaşılamadı. Biraz sonra tekrar dene." };
  }
}
