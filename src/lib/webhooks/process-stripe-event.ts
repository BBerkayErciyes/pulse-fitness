import { eq, sql } from "drizzle-orm";
import type Stripe from "stripe";
import { getDb } from "@/db";
import { webhookEvents } from "@/db/schema";
import { InvalidSubscriptionTransitionError } from "@/lib/subscriptions/state-machine";
import { PermanentSyncError, refreshSubscription } from "@/lib/subscriptions/stripe-sync";

export type ProcessOutcome = "processed" | "duplicate" | "failed" | "ignored";

/** The only parts of an event we act on, and the only parts we store. */
export interface EventRef {
  subscriptionId?: string;
  userIdHint?: string;
}

const idOf = (value: string | { id: string }) => (typeof value === "string" ? value : value.id);

/**
 * What to sync for an event, or null when the event is not ours to handle.
 * Events can arrive out of order, so the snapshot inside them is never
 * trusted: we only take the subscription id and re-read it from Stripe.
 */
export function eventRef(event: Stripe.Event): EventRef | null {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      if (session.mode !== "subscription" || !session.subscription) return null;
      return {
        subscriptionId: idOf(session.subscription),
        ...(session.client_reference_id ? { userIdHint: session.client_reference_id } : {}),
      };
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
      return { subscriptionId: event.data.object.id };
    default:
      return null;
  }
}

/**
 * Idempotent event processing. Everything runs in ONE transaction:
 *
 *  1. Claim the event id. No row back means it was already processed: skip.
 *     A previously FAILED event is claimed again, so resending it from Stripe
 *     or the admin panel retries it. A concurrent duplicate blocks on the
 *     unique index until the first delivery commits or rolls back.
 *  2. Sync the subscription and mark the event `processed`.
 *  3. Transient error (DB, Stripe API): throw, the whole transaction rolls
 *     back including the claim, and Stripe's retry is processed normally.
 *     Permanent error: the sync is rolled back to a savepoint, the event is
 *     committed as `failed`, and Stripe gets a 200 so it stops retrying.
 */
export async function processEvent(id: string, type: string, ref: EventRef): Promise<ProcessOutcome> {
  const { subscriptionId, userIdHint } = ref;
  if (!subscriptionId) return "ignored";

  return getDb().transaction(async (tx) => {
    const [claimed] = await tx
      .insert(webhookEvents)
      .values({ eventId: id, type, payload: ref })
      .onConflictDoUpdate({
        target: webhookEvents.eventId,
        set: { status: "received", error: null, processedAt: null, attempts: sql`${webhookEvents.attempts} + 1` },
        setWhere: eq(webhookEvents.status, "failed"),
      })
      .returning({ id: webhookEvents.id });
    if (!claimed) return "duplicate";

    const finish = (status: "processed" | "failed", error: string | null = null) =>
      tx.update(webhookEvents).set({ status, error, processedAt: new Date() }).where(eq(webhookEvents.id, claimed.id));

    try {
      await tx.transaction((savepoint) => refreshSubscription(savepoint, subscriptionId, userIdHint ?? null));
    } catch (err) {
      if (err instanceof PermanentSyncError || err instanceof InvalidSubscriptionTransitionError) {
        console.error(`[stripe-webhook] ${id} (${type}) failed permanently:`, err.message);
        await finish("failed", err.message);
        return "failed";
      }
      throw err;
    }

    await finish("processed");
    return "processed";
  });
}

export async function processStripeEvent(event: Stripe.Event): Promise<ProcessOutcome> {
  const ref = eventRef(event);
  return ref ? processEvent(event.id, event.type, ref) : "ignored";
}
