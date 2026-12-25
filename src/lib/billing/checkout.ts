import { and, eq, ne } from "drizzle-orm";
import type Stripe from "stripe";
import { getDb, type Tx } from "@/db";
import { lockBilling } from "@/db/locks";
import { subscriptions, users } from "@/db/schema";
import { localePath, type Locale } from "@/i18n/config";
import { getStripe, isMissingInStripe } from "@/lib/stripe";
import { refreshSubscription } from "@/lib/subscriptions/stripe-sync";

export interface CheckoutInput {
  userId: string;
  priceId: string;
  appUrl: string;
  customerId: string;
  locale: Locale;
}

/**
 * Checkout Session params. The user id is attached twice on purpose:
 * - client_reference_id: read by the checkout.session.completed handler.
 * - subscription_data.metadata.user_id: lives on the subscription itself, so
 *   customer.subscription.* events can be linked even if they arrive first.
 */
export function buildCheckoutSessionParams(input: CheckoutInput): Stripe.Checkout.SessionCreateParams {
  return {
    mode: "subscription",
    line_items: [{ price: input.priceId, quantity: 1 }],
    client_reference_id: input.userId,
    subscription_data: { metadata: { user_id: input.userId } },
    metadata: { user_id: input.userId },
    customer: input.customerId,
    allow_promotion_codes: true,
    locale: input.locale,
    success_url: `${input.appUrl}${localePath(input.locale, "/dashboard")}?success=true`,
    cancel_url: `${input.appUrl}${localePath(input.locale, "/dashboard")}?canceled=true`,
  };
}

// Statuses that leave nothing to pay for or enter with. Everything else counts
// as an existing membership and blocks a second purchase.
const DEAD_STATUSES = new Set<Stripe.Subscription.Status>(["canceled", "incomplete_expired", "incomplete"]);

export async function liveStripeSubscriptionIds(customerId: string): Promise<string[]> {
  const ids: string[] = [];
  for await (const sub of getStripe().subscriptions.list({ customer: customerId, status: "all", limit: 100 })) {
    if (!DEAD_STATUSES.has(sub.status)) ids.push(sub.id);
  }
  return ids;
}

/** Makes every unpaid Checkout page of this customer unusable. */
export async function expireOpenSessions(customerId: string): Promise<void> {
  const open = await getStripe().checkout.sessions.list({ customer: customerId, status: "open", limit: 100 });
  for (const session of open.data) {
    try {
      await getStripe().checkout.sessions.expire(session.id);
    } catch (err) {
      // Paid or expired in the meantime is fine; still open is not.
      const current = await getStripe().checkout.sessions.retrieve(session.id);
      if (current.status === "open") throw err;
    }
  }
}

/** The member's Stripe customer, created on first use and remembered. */
async function ensureCustomer(tx: Tx, user: { id: string; email: string | null }): Promise<string | null> {
  const [profile] = await tx
    .select({ stripeCustomerId: users.stripeCustomerId })
    .from(users)
    .where(eq(users.id, user.id));
  if (!profile) return null;

  if (profile.stripeCustomerId) {
    try {
      const existing = await getStripe().customers.retrieve(profile.stripeCustomerId);
      if (!existing.deleted) return existing.id;
    } catch (err) {
      if (!isMissingInStripe(err)) throw err;
    }
  }

  const customer = await getStripe().customers.create({
    ...(user.email ? { email: user.email } : {}),
    metadata: { user_id: user.id },
  });
  await tx.update(users).set({ stripeCustomerId: customer.id }).where(eq(users.id, user.id));
  return customer.id;
}

export type CheckoutResult =
  | { ok: true; url: string }
  | { ok: false; error: "already_subscribed" | "user_not_found" };

/**
 * Starts a Checkout Session such that one member can never pay twice:
 *
 *  1. All starts of one member are serialized by a lock.
 *  2. Older open sessions are expired, so at most one payment page works. A
 *     page left open in another tab stops accepting payment.
 *  3. Stripe is then asked for live subscriptions. This also sees a payment
 *     whose webhook has not reached us yet. The order matters: a session paid
 *     just before step 2 shows up here as a subscription.
 */
export async function startCheckout(input: {
  user: { id: string; email: string | null };
  priceId: string;
  appUrl: string;
  locale: Locale;
}): Promise<CheckoutResult> {
  return getDb().transaction(async (tx) => {
    await lockBilling(tx, input.user.id);

    const [live] = await tx
      .select({ id: subscriptions.id })
      .from(subscriptions)
      .where(and(eq(subscriptions.userId, input.user.id), ne(subscriptions.status, "canceled")))
      .limit(1);
    if (live) return { ok: false, error: "already_subscribed" };

    const customerId = await ensureCustomer(tx, input.user);
    if (!customerId) return { ok: false, error: "user_not_found" };

    await expireOpenSessions(customerId);
    const [paidId] = await liveStripeSubscriptionIds(customerId);
    if (paidId) {
      // Paid, but unknown here: its webhook is late or was lost. Store it now.
      await refreshSubscription(tx, paidId, input.user.id);
      return { ok: false, error: "already_subscribed" };
    }

    const session = await getStripe().checkout.sessions.create(
      buildCheckoutSessionParams({
        userId: input.user.id, priceId: input.priceId, appUrl: input.appUrl, locale: input.locale, customerId,
      }),
    );
    if (!session.url) throw new Error(`Checkout session ${session.id} has no url`);
    return { ok: true, url: session.url };
  });
}
