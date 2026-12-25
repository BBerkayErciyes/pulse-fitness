import { and, eq, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { lockBilling } from "@/db/locks";
import { subscriptions, users } from "@/db/schema";
import { expireOpenSessions, liveStripeSubscriptionIds } from "@/lib/billing/checkout";
import { getStripe, isMissingInStripe } from "@/lib/stripe";

export type DeleteAccountResult = { ok: true } | { ok: false; reason: "not_found" | "staff_account" | "billing_failed" };

/**
 * Deletes a member for good. Billing goes first: if Stripe cannot confirm the
 * cancellation, nothing is deleted, so nobody is charged for an account that
 * no longer exists. The billing lock keeps a checkout from starting meanwhile.
 *
 * Deleting auth.users cascades to profile, subscriptions, freezes and
 * consents. Gate logs stay for the statistics with user_id set to NULL. The
 * Stripe customer is kept because invoices must be retained for accounting.
 */
export async function deleteAccount(userId: string): Promise<DeleteAccountResult> {
  return getDb().transaction(async (tx): Promise<DeleteAccountResult> => {
    await lockBilling(tx, userId);
    const [user] = await tx
      .select({ role: users.role, stripeCustomerId: users.stripeCustomerId })
      .from(users)
      .where(eq(users.id, userId));
    if (!user) return { ok: false, reason: "not_found" };
    // Would leave the gym without an admin; the role has to be removed first.
    if (user.role !== "member") return { ok: false, reason: "staff_account" };

    try {
      // Our own rows too: a subscription created in the Stripe Dashboard may
      // belong to another customer object.
      const known = await tx
        .select({ id: subscriptions.stripeSubscriptionId })
        .from(subscriptions)
        .where(and(eq(subscriptions.userId, userId), ne(subscriptions.status, "canceled")));
      const live = user.stripeCustomerId ? await liveAtStripe(user.stripeCustomerId) : [];
      for (const id of new Set([...known.map((s) => s.id), ...live])) await cancelIfPresent(id);
    } catch (err) {
      console.error(`[account] could not cancel billing of ${userId}:`, err instanceof Error ? err.message : err);
      return { ok: false, reason: "billing_failed" };
    }

    // Free-text remarks about the member would survive the anonymous log rows.
    await tx.execute(sql`UPDATE public.access_logs SET note = NULL WHERE user_id = ${userId}`);
    await tx.execute(sql`DELETE FROM auth.users WHERE id = ${userId}`);
    return { ok: true };
  });
}

/** Closes open payment pages, then lists what is still running. */
async function liveAtStripe(customerId: string): Promise<string[]> {
  try {
    await expireOpenSessions(customerId);
    return await liveStripeSubscriptionIds(customerId);
  } catch (err) {
    if (isMissingInStripe(err)) return []; // no such customer
    throw err;
  }
}

async function cancelIfPresent(subscriptionId: string) {
  try {
    await getStripe().subscriptions.cancel(subscriptionId, { cancellation_details: { comment: "Account deleted by the member" } });
  } catch (err) {
    if (!isMissingInStripe(err)) throw err; // already ended is fine
  }
}
