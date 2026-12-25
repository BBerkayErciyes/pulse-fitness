import { and, desc, eq, gt, sql } from "drizzle-orm";
import Stripe from "stripe";
import { getDb, type DbOrTx } from "@/db";
import { lockFreezeQuota, lockSubscription } from "@/db/locks";
import { subscriptionFreezes, subscriptions } from "@/db/schema";
import { getStripe } from "@/lib/stripe";
import type { PlanInfo } from "./dashboard";
import {
  addDays,
  extendedPeriodEnd,
  freezeBlocker,
  freezeToMetadata,
  isFrozenAt,
  remainingFreezeDays,
  type FreezeRecord,
} from "./freeze-rules";
import type { ActionResult } from "./stripe-actions";
import { endsWithPeriod, PermanentSyncError, refreshSubscription, syncStripeSubscription } from "./stripe-sync";

// How a freeze works (docs/adr/0002-freeze-with-trial-end.md):
//  - entry is refused while now is inside [frozen_from, frozen_until);
//  - the renewal date moves by the same length: Stripe's trial_end is set to
//    base period end + freeze length, with proration_behavior "none".
// Stripe then reports the subscription as "trialing" until the new renewal
// date. mapStripeStatus() stores that as active, so it never looks like a free
// trial to members or staff.

/** Self-service freeze is a yearly-plan perk (see the /pricing feature list). */
export const planAllowsSelfFreeze = (plan: Pick<PlanInfo, "interval">) => plan.interval === "year";

const seconds = (date: Date) => Math.ceil(date.getTime() / 1000);
const wholeSecond = (date: Date) => new Date(Math.floor(date.getTime() / 1000) * 1000);
const fail = (message: string): ActionResult => ({ ok: false, message });

/** The freeze in force now, or else the latest one; null when never frozen. */
export async function latestFreeze(subscriptionId: string, db: DbOrTx = getDb()) {
  const [row] = await db
    .select()
    .from(subscriptionFreezes)
    .where(and(eq(subscriptionFreezes.subscriptionId, subscriptionId), eq(subscriptionFreezes.status, "applied")))
    .orderBy(desc(subscriptionFreezes.frozenFrom))
    .limit(1);
  return row ?? null;
}

/** Counted per member, not per subscription: re-subscribing does not reset it. */
export async function getRemainingFreezeDays(userId: string, now = new Date(), db: DbOrTx = getDb()) {
  const history = await db
    .select({ frozenFrom: subscriptionFreezes.frozenFrom, frozenUntil: subscriptionFreezes.frozenUntil })
    .from(subscriptionFreezes)
    .where(and(eq(subscriptionFreezes.userId, userId), gt(subscriptionFreezes.frozenUntil, addDays(now, -365))));
  return remainingFreezeDays(history, now);
}

async function loadSubscription(db: DbOrTx, subscriptionId: string) {
  const [row] = await db.select().from(subscriptions).where(eq(subscriptions.id, subscriptionId));
  return row ?? null;
}

/**
 * Freezes a subscription for `days` days from now.
 *
 * 1. In one transaction: re-read the subscription from Stripe, check the
 *    rules and store a `pending` freeze. The row reserves the quota.
 * 2. In a second one: move the renewal date in Stripe. The sync that follows
 *    finds the freeze in the metadata and marks the row `applied`.
 *
 * If step 2 is interrupted after Stripe accepted it, the webhook or the daily
 * maintenance run completes it. If Stripe refused, the pending row is removed.
 */
export async function freezeSubscription(input: {
  subscriptionId: string;
  days: number;
  actorId: string | null;
}): Promise<ActionResult> {
  const { subscriptionId, days, actorId } = input;
  const row = await loadSubscription(getDb(), subscriptionId);
  if (!row) return fail("Abonelik bulunamadı.");
  const stripeId = row.stripeSubscriptionId;

  let freeze: FreezeRecord;
  try {
    const prepared = await getDb().transaction(async (tx): Promise<{ freeze: FreezeRecord } | { error: string }> => {
      await lockFreezeQuota(tx, row.userId);
      await refreshSubscription(tx, stripeId);
      const sub = (await loadSubscription(tx, subscriptionId))!;
      const now = wholeSecond(new Date());

      const blocker = freezeBlocker(sub, await latestFreeze(subscriptionId, tx), now);
      if (blocker) return { error: blocker };
      const [pending] = await tx
        .select({ id: subscriptionFreezes.id })
        .from(subscriptionFreezes)
        .where(and(eq(subscriptionFreezes.subscriptionId, subscriptionId), eq(subscriptionFreezes.status, "pending")));
      if (pending) return { error: "Önceki dondurma işlemi hâlâ tamamlanıyor. Biraz sonra tekrar dene." };
      const remaining = await getRemainingFreezeDays(row.userId, now, tx);
      if (days > remaining) {
        return {
          error: remaining === 0 ? "Son 365 gündeki dondurma hakkın doldu." : `En fazla ${remaining} gün dondurulabilir.`,
        };
      }

      const [created] = await tx
        .insert(subscriptionFreezes)
        .values({
          subscriptionId,
          userId: row.userId,
          requestedDays: days,
          frozenFrom: now,
          frozenUntil: addDays(now, days),
          basePeriodEnd: sub.currentPeriodEnd,
          createdBy: actorId,
        })
        .returning();
      return { freeze: created! };
    });
    if ("error" in prepared) return fail(prepared.error);
    freeze = prepared.freeze;
  } catch (err) {
    console.error(`[freeze] could not prepare ${stripeId}:`, err instanceof Error ? err.message : err);
    return fail(
      err instanceof PermanentSyncError
        ? "Bu abonelik Stripe'ta bulunamadı."
        : "Ödeme sistemine ulaşılamadı. Biraz sonra tekrar dene.",
    );
  }

  const dropPending = () =>
    getDb()
      .delete(subscriptionFreezes)
      .where(and(eq(subscriptionFreezes.id, freeze.id), eq(subscriptionFreezes.status, "pending")));

  try {
    const applied = await getDb().transaction(async (tx) => {
      await lockSubscription(tx, stripeId);
      // If the subscription renewed since the first step, the planned date
      // would cut the period that was just paid for.
      const current = await getStripe().subscriptions.retrieve(stripeId);
      const periodEnd = current.items.data[0]?.current_period_end;
      if (periodEnd !== seconds(freeze.basePeriodEnd) || endsWithPeriod(current, periodEnd)) return false;
      const sub = await getStripe().subscriptions.update(
        stripeId,
        {
          trial_end: seconds(extendedPeriodEnd(freeze.basePeriodEnd, freeze)),
          proration_behavior: "none",
          metadata: freezeToMetadata(freeze),
        },
        { idempotencyKey: `freeze-${freeze.id}` },
      );
      await syncStripeSubscription(tx, sub);
      return true;
    });
    if (!applied) {
      await dropPending();
      return fail("Üyeliğin bu sırada değişti. Sayfayı yenileyip tekrar dene.");
    }
    return { ok: true, message: `Üyelik ${days} gün donduruldu.` };
  } catch (err) {
    console.error(`[freeze] ${freeze.id} on ${stripeId} failed:`, err instanceof Error ? err.message : err);
    if (err instanceof Stripe.errors.StripeInvalidRequestError) {
      await dropPending();
      return fail("Stripe bu işlemi reddetti. Üyelik dondurulmadı.");
    }
    // Unknown outcome: keep the pending row until Stripe tells us.
    return fail("Dondurma şu an doğrulanamadı. Birkaç dakika sonra sayfayı yenileyip kontrol et.");
  }
}

/**
 * Ends the current freeze now. The renewal date is moved to the base period
 * end plus the time actually spent frozen, to the second.
 */
export async function unfreezeSubscription(subscriptionId: string): Promise<ActionResult> {
  const row = await loadSubscription(getDb(), subscriptionId);
  if (!row) return fail("Abonelik bulunamadı.");
  const stripeId = row.stripeSubscriptionId;

  try {
    return await getDb().transaction(async (tx): Promise<ActionResult> => {
      const current = await refreshSubscription(tx, stripeId);
      const freeze = await latestFreeze(subscriptionId, tx);
      const now = wholeSecond(new Date());

      if (!isFrozenAt(freeze, now)) {
        // Freezes made before migration 0011 used Stripe's pause_collection.
        if (!current.pause_collection) return fail("Bu üyelik dondurulmuş değil.");
        await syncStripeSubscription(tx, await getStripe().subscriptions.update(stripeId, { pause_collection: "" }));
        return { ok: true, message: "Dondurma kaldırıldı, üyelik yeniden aktif." };
      }

      const ended: FreezeRecord = { ...freeze!, frozenUntil: now };
      const plannedEnd = seconds(extendedPeriodEnd(freeze!.basePeriodEnd, freeze!));
      const newEnd = seconds(extendedPeriodEnd(freeze!.basePeriodEnd, ended));
      // Move the renewal only if it still is where this freeze put it. After a
      // plan change or a manual edit in Stripe, taking days back could charge
      // the member early.
      const stillOurs = current.status === "trialing" && current.trial_end === plannedEnd;
      const sub = await getStripe().subscriptions.update(stripeId, {
        metadata: freezeToMetadata(ended),
        ...(stillOurs ? { trial_end: newEnd, proration_behavior: "none" as const } : {}),
        // A cancellation booked during the freeze stays on the period end.
        ...(stillOurs && !current.cancel_at_period_end && current.cancel_at === plannedEnd ? { cancel_at: newEnd } : {}),
      });
      await syncStripeSubscription(tx, sub);
      return { ok: true, message: "Dondurma kaldırıldı, üyelik yeniden aktif." };
    });
  } catch (err) {
    console.error(`[freeze] unfreeze ${stripeId} failed:`, err instanceof Error ? err.message : err);
    return fail("Dondurma kaldırılamadı. Biraz sonra tekrar dene.");
  }
}

/** Finishes or drops freezes whose Stripe call was interrupted. */
export async function settlePendingFreezes(): Promise<number> {
  const stale = await getDb()
    .select({ id: subscriptionFreezes.id, stripeSubscriptionId: subscriptions.stripeSubscriptionId })
    .from(subscriptionFreezes)
    .innerJoin(subscriptions, eq(subscriptions.id, subscriptionFreezes.subscriptionId))
    .where(
      and(
        eq(subscriptionFreezes.status, "pending"),
        sql`${subscriptionFreezes.createdAt} < now() - interval '10 minutes'`,
      ),
    );
  for (const f of stale) {
    try {
      await getDb().transaction(async (tx) => {
        // The sync marks the freeze applied if Stripe knows it.
        await refreshSubscription(tx, f.stripeSubscriptionId);
        await tx
          .delete(subscriptionFreezes)
          .where(and(eq(subscriptionFreezes.id, f.id), eq(subscriptionFreezes.status, "pending")));
      });
    } catch (err) {
      // One unreachable subscription must not hold up the others.
      console.error(`[freeze] could not settle ${f.id}:`, err instanceof Error ? err.message : err);
    }
  }
  return stale.length;
}
