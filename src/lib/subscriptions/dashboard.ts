import { cache } from "react";
import { desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { accessLogs, subscriptions, users } from "@/db/schema";
import { getStripe } from "@/lib/stripe";
import { latestFreezeJoin, toFreezeWindow } from "./freeze-query";

export interface PlanInfo {
  /** False when Stripe could not be reached or the price does not exist. */
  found: boolean;
  /** The product name in Stripe; planLabel() turns it into what people see. */
  name: string;
  /** Minor units (kuruş), for comparisons such as yearly savings. */
  unitAmount: number | null;
  currency: string | null;
  interval: string | null;
  /** e.g. 3 for "every 3 months"; 1 when not recurring or unknown. */
  intervalCount: number;
}

/**
 * Human-readable plan from the Stripe price id. Falls back to the raw id if
 * Stripe is unreachable or the price does not exist, so pages still render.
 */
export const getPlanInfo = cache(async (priceId: string): Promise<PlanInfo> => {
  try {
    const price = await getStripe().prices.retrieve(priceId, { expand: ["product"] });
    const product = typeof price.product === "string" || "deleted" in price.product ? null : price.product;
    return {
      found: true,
      name: product?.name ?? price.nickname ?? priceId,
      unitAmount: price.unit_amount,
      currency: price.currency,
      interval: price.recurring?.interval ?? null,
      intervalCount: price.recurring?.interval_count ?? 1,
    };
  } catch {
    return { found: false, name: priceId, unitAmount: null, currency: null, interval: null, intervalCount: 1 };
  }
});

// Queries run through Drizzle (bypassing RLS), so every one is scoped to the
// verified user id passed in by the caller.
export async function getMemberDashboard(userId: string) {
  const db = getDb();

  const [profile] = await db
    .select({ firstName: users.firstName, lastName: users.lastName, role: users.role })
    .from(users)
    .where(eq(users.id, userId));

  // Prefer the live subscription; otherwise show the most recent ended one.
  const freeze = latestFreezeJoin(db);
  const [row] = await db
    .select({
      planId: subscriptions.planId,
      status: subscriptions.status,
      currentPeriodStart: subscriptions.currentPeriodStart,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
      pastDueSince: subscriptions.pastDueSince,
      pauseResumesAt: subscriptions.pauseResumesAt,
      frozenFrom: freeze.frozenFrom,
      frozenUntil: freeze.frozenUntil,
    })
    .from(subscriptions)
    .leftJoin(freeze, eq(freeze.subscriptionId, subscriptions.id))
    .where(eq(subscriptions.userId, userId))
    .orderBy(sql`${subscriptions.status} = 'canceled'`, desc(subscriptions.createdAt))
    .limit(1);
  const subscription = row ? { ...row, freeze: toFreezeWindow(row) } : null;

  const recentVisits = await db
    .select({ id: accessLogs.id, createdAt: accessLogs.createdAt, granted: accessLogs.granted, reason: accessLogs.reason })
    .from(accessLogs)
    .where(eq(accessLogs.userId, userId))
    .orderBy(desc(accessLogs.createdAt))
    .limit(5);

  return { profile: profile ?? null, subscription, recentVisits };
}

export type MemberDashboard = Awaited<ReturnType<typeof getMemberDashboard>>;
export type DashboardSubscription = NonNullable<MemberDashboard["subscription"]>;
