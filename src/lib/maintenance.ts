import { and, asc, eq, inArray, lt, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { accessLogs, rateLimits, subscriptions, webhookEvents } from "@/db/schema";
import { settlePendingFreezes } from "@/lib/subscriptions/freeze";
import { refreshSubscription } from "@/lib/subscriptions/stripe-sync";

/** How long personal and technical records are kept. Documented in the README. */
export const RETENTION_DAYS = {
  accessLogs: 365,
  processedEvents: 90,
  failedEvents: 365,
  rateLimits: 1,
} as const;

const RECONCILE_LIMIT = 100;
const olderThan = (days: number) => sql`now() - make_interval(days => ${days})`;

/**
 * Re-reads subscriptions that should have changed by now: the period is over
 * or a payment is overdue. Repairs rows whose webhook never arrived.
 */
async function reconcileSubscriptions() {
  const due = await getDb()
    .select({ stripeSubscriptionId: subscriptions.stripeSubscriptionId })
    .from(subscriptions)
    .where(
      and(
        ne(subscriptions.status, "canceled"),
        or(eq(subscriptions.status, "past_due"), lt(subscriptions.currentPeriodEnd, sql`now() - interval '1 hour'`)),
      ),
    )
    // Least recently synced first, so a permanent failure cannot starve the rest.
    .orderBy(asc(subscriptions.updatedAt))
    .limit(RECONCILE_LIMIT);

  let failed = 0;
  for (const { stripeSubscriptionId } of due) {
    try {
      await getDb().transaction((tx) => refreshSubscription(tx, stripeSubscriptionId));
    } catch (err) {
      failed++;
      console.error(`[maintenance] ${stripeSubscriptionId} not reconciled:`, err instanceof Error ? err.message : err);
      await getDb()
        .update(subscriptions)
        .set({ updatedAt: new Date() })
        .where(eq(subscriptions.stripeSubscriptionId, stripeSubscriptionId));
    }
  }
  return { checked: due.length, failed };
}

async function purgeOldRecords() {
  const db = getDb();
  const logs = await db.delete(accessLogs).where(lt(accessLogs.createdAt, olderThan(RETENTION_DAYS.accessLogs)));
  const events = await db
    .delete(webhookEvents)
    .where(
      or(
        and(inArray(webhookEvents.status, ["received", "processed"]), lt(webhookEvents.createdAt, olderThan(RETENTION_DAYS.processedEvents))),
        lt(webhookEvents.createdAt, olderThan(RETENTION_DAYS.failedEvents)),
      ),
    );
  await db.delete(rateLimits).where(lt(rateLimits.windowStart, olderThan(RETENTION_DAYS.rateLimits)));
  return { accessLogs: logs.count, webhookEvents: events.count };
}

export async function runMaintenance() {
  const settledFreezes = await settlePendingFreezes();
  const { checked, failed } = await reconcileSubscriptions();
  const purged = await purgeOldRecords();
  return { settledFreezes, reconciled: checked - failed, failed, purged };
}
