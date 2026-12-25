import type { SubscriptionStatus } from "@/db/schema";
import { isFrozenAt, type FreezeWindow } from "@/lib/subscriptions/freeze-rules";

// Pure entry rules: no database, no clock. The gate, QR generation, the
// dashboard and the front desk all decide through evaluateAccess().

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** How long a member may keep entering after a failed payment. */
export const PAST_DUE_GRACE_DAYS = 7;

/**
 * An active subscription is trusted this long past its period end. Stripe
 * retries webhooks for up to three days, so a delayed renewal event does not
 * lock out a paying member, while a lost cancellation cannot grant access forever.
 */
export const RENEWAL_TOLERANCE_DAYS = 3;

/** The same member cannot be admitted twice within this window (pass-back). */
export const REENTRY_BLOCK_SECONDS = 5 * 60;

export interface AccessSubject {
  status: SubscriptionStatus;
  currentPeriodEnd: Date;
  cancelAtPeriodEnd: boolean;
  pastDueSince: Date | null;
  /** The latest applied freeze, whether or not it is still running. */
  freeze: FreezeWindow | null;
}

export type AccessDenial =
  | "no_subscription"
  | "subscription_paused"
  | "subscription_frozen"
  | "subscription_expired"
  | "payment_overdue";

export type AccessVerdict = { allowed: true } | { allowed: false; reason: AccessDenial };

const deny = (reason: AccessDenial): AccessVerdict => ({ allowed: false, reason });

export function graceEndsAt(pastDueSince: Date): Date {
  return new Date(pastDueSince.getTime() + PAST_DUE_GRACE_DAYS * DAY_MS);
}

export function evaluateAccess(sub: AccessSubject | null, now: Date): AccessVerdict {
  if (!sub || sub.status === "canceled") return deny("no_subscription");

  if (isFrozenAt(sub.freeze, now)) return deny("subscription_frozen");

  switch (sub.status) {
    case "paused":
      return deny("subscription_paused");
    case "past_due":
      // Without a start date the grace period cannot be measured: fail closed.
      return sub.pastDueSince && now < graceEndsAt(sub.pastDueSince) ? { allowed: true } : deny("payment_overdue");
    case "active": {
      // A subscription set to cancel never renews, so there is no event to wait for.
      const toleranceMs = sub.cancelAtPeriodEnd ? 0 : RENEWAL_TOLERANCE_DAYS * DAY_MS;
      return now.getTime() < sub.currentPeriodEnd.getTime() + toleranceMs
        ? { allowed: true }
        : deny("subscription_expired");
    }
  }
}
