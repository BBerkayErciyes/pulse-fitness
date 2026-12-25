import { and, eq, isNull, ne } from "drizzle-orm";
import type Stripe from "stripe";
import type { Tx } from "@/db";
import { lockSubscription } from "@/db/locks";
import { subscriptionFreezes, subscriptions, users, type SubscriptionStatus } from "@/db/schema";
import { getStripe, isMissingInStripe } from "@/lib/stripe";
import { freezeFromMetadata } from "./freeze-rules";
import { assertTransition } from "./state-machine";

// Errors that retrying the webhook will never fix. The event is recorded as
// `failed` and acknowledged so Stripe stops redelivering it.
export class PermanentSyncError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PermanentSyncError";
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Maps a Stripe subscription to our status enum. Returns null for `incomplete`
 * (first payment still pending) — such subscriptions are not stored yet.
 */
export function mapStripeStatus(sub: Stripe.Subscription): SubscriptionStatus | null {
  switch (sub.status) {
    case "active":
    // We sell no free trials: a trialing subscription is a paid one whose
    // renewal date was moved by a freeze.
    case "trialing":
      // Dashboard "pause payment collection" keeps Stripe status `active`.
      return sub.pause_collection ? "paused" : "active";
    case "past_due":
    case "unpaid":
      return "past_due";
    case "paused":
      return "paused";
    case "canceled":
    case "incomplete_expired":
      return "canceled";
    case "incomplete":
      return null;
    default:
      throw new PermanentSyncError(`Unknown Stripe subscription status: ${sub.status}`);
  }
}

function customerId(sub: Stripe.Subscription): string {
  return typeof sub.customer === "string" ? sub.customer : sub.customer.id;
}

async function resolveUserId(
  tx: Tx,
  sub: Stripe.Subscription,
  userIdHint: string | null,
): Promise<string> {
  const candidate = sub.metadata.user_id || userIdHint;
  if (candidate) {
    if (!UUID_RE.test(candidate)) {
      throw new PermanentSyncError(`Invalid user id on subscription ${sub.id}: ${candidate}`);
    }
    const [user] = await tx.select({ id: users.id }).from(users).where(eq(users.id, candidate));
    if (!user) {
      throw new PermanentSyncError(`User ${candidate} for subscription ${sub.id} does not exist`);
    }
    return user.id;
  }

  const [byCustomer] = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.stripeCustomerId, customerId(sub)));
  if (!byCustomer) {
    throw new PermanentSyncError(`Cannot resolve user for subscription ${sub.id}`);
  }
  return byCustomer.id;
}

/**
 * True when the subscription will end with the current period. The flag is
 * set by our own cancel action; a cancellation date can also arrive as a plain
 * `cancel_at` timestamp (Dashboard, portal, subscription schedules).
 */
export function endsWithPeriod(sub: Stripe.Subscription, periodEnd: number): boolean {
  return sub.cancel_at_period_end || (sub.cancel_at !== null && sub.cancel_at <= periodEnd);
}

/**
 * Fetches a subscription from Stripe and syncs it. The lock is taken BEFORE
 * the fetch: of two concurrent syncs, the later one also reads later, so an
 * older snapshot can never overwrite a newer one.
 */
export async function refreshSubscription(
  tx: Tx,
  stripeSubscriptionId: string,
  userIdHint: string | null = null,
): Promise<Stripe.Subscription> {
  await lockSubscription(tx, stripeSubscriptionId);
  let sub: Stripe.Subscription;
  try {
    sub = await getStripe().subscriptions.retrieve(stripeSubscriptionId);
  } catch (err) {
    if (isMissingInStripe(err)) throw new PermanentSyncError(`Subscription ${stripeSubscriptionId} does not exist in Stripe`);
    throw err;
  }
  await syncStripeSubscription(tx, sub, userIdHint);
  return sub;
}

/**
 * Upserts our subscriptions row from the authoritative Stripe subscription,
 * enforcing the state machine on status changes. The caller must hold
 * lockSubscription() since before it obtained `sub`.
 */
export async function syncStripeSubscription(
  tx: Tx,
  sub: Stripe.Subscription,
  userIdHint: string | null = null,
): Promise<void> {
  const status = mapStripeStatus(sub);
  if (status === null) return;

  // Since API 2025-03-31 billing periods live on subscription items.
  const item = sub.items.data[0];
  if (!item) {
    throw new PermanentSyncError(`Subscription ${sub.id} has no items`);
  }

  const fields = {
    planId: item.price.id,
    status,
    currentPeriodStart: new Date(item.current_period_start * 1000),
    currentPeriodEnd: new Date(item.current_period_end * 1000),
    cancelAtPeriodEnd: endsWithPeriod(sub, item.current_period_end),
    pauseResumesAt:
      status === "paused" && sub.pause_collection?.resumes_at
        ? new Date(sub.pause_collection.resumes_at * 1000)
        : null,
    // Stripe also sets canceled_at when a cancellation is merely scheduled;
    // we only record it once the subscription is actually canceled.
    canceledAt:
      status === "canceled"
        ? new Date((sub.canceled_at ?? sub.ended_at ?? Math.floor(Date.now() / 1000)) * 1000)
        : null,
  };

  const [existing] = await tx
    .select({ id: subscriptions.id, userId: subscriptions.userId, status: subscriptions.status, pastDueSince: subscriptions.pastDueSince })
    .from(subscriptions)
    .where(eq(subscriptions.stripeSubscriptionId, sub.id))
    .for("update");
  // Set once per failed-payment episode, so retries do not extend the grace period.
  const pastDueSince = status === "past_due" ? (existing?.pastDueSince ?? new Date()) : null;

  if (existing) {
    // Same-status updates (renewals, plan changes) are not transitions.
    if (existing.status !== status) {
      assertTransition(existing.status, status);
    }
    await tx.update(subscriptions).set({ ...fields, pastDueSince }).where(eq(subscriptions.id, existing.id));
    await syncFreeze(tx, sub, existing);
    return;
  }

  // Never seen and already over (e.g. incomplete_expired): nothing to track.
  if (status === "canceled") return;

  const userId = await resolveUserId(tx, sub, userIdHint);
  await assertNoOtherLiveSubscription(tx, userId, sub.id);
  // Checkout stores the customer up front; this covers subscriptions created
  // in the Stripe Dashboard for a member without one.
  await tx
    .update(users)
    .set({ stripeCustomerId: customerId(sub) })
    .where(and(eq(users.id, userId), isNull(users.stripeCustomerId)));
  await tx.insert(subscriptions).values({ userId, stripeSubscriptionId: sub.id, ...fields, pastDueSince });
}

/** Brings the freeze row in line with the freeze stored on the Stripe subscription. */
async function syncFreeze(tx: Tx, sub: Stripe.Subscription, row: { id: string; userId: string }) {
  const freeze = freezeFromMetadata(sub.metadata);
  if (!freeze) return;
  await tx
    .insert(subscriptionFreezes)
    .values({ ...freeze, status: "applied", subscriptionId: row.id, userId: row.userId })
    .onConflictDoUpdate({
      target: subscriptionFreezes.id,
      set: { status: "applied", frozenUntil: freeze.frozenUntil },
      setWhere: eq(subscriptionFreezes.subscriptionId, row.id),
    });
}

/**
 * A member has at most one live subscription (partial unique index). If our
 * other row is merely stale it is refreshed first; if it really is live, the
 * new one is a duplicate purchase. That is recorded as a failed event for an
 * admin to refund: refunding money automatically is not this code's call.
 */
async function assertNoOtherLiveSubscription(tx: Tx, userId: string, stripeSubscriptionId: string) {
  const liveOther = () =>
    tx
      .select({ stripeSubscriptionId: subscriptions.stripeSubscriptionId })
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.userId, userId),
          ne(subscriptions.status, "canceled"),
          ne(subscriptions.stripeSubscriptionId, stripeSubscriptionId),
        ),
      );

  const [other] = await liveOther();
  if (!other) return;
  await refreshSubscription(tx, other.stripeSubscriptionId);
  if ((await liveOther()).length > 0) {
    throw new PermanentSyncError(
      `Duplicate subscription ${stripeSubscriptionId}: user ${userId} already has ${other.stripeSubscriptionId}. Cancel and refund one of them in Stripe.`,
    );
  }
}
