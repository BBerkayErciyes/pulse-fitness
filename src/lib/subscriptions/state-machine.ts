import type { SubscriptionStatus } from "@/db/schema";

// We store snapshots of Stripe's current state, not a stream of events, so an
// intermediate status can be skipped: a frozen subscription whose renewal
// failed before we looked goes straight from paused to past_due. The only real
// invariant is that `canceled` is terminal. Re-subscribing creates a new row
// (the partial unique index allows it once the old one is canceled).
export const SUBSCRIPTION_TRANSITIONS: Record<SubscriptionStatus, readonly SubscriptionStatus[]> = {
  active: ["past_due", "paused", "canceled"],
  past_due: ["active", "paused", "canceled"],
  paused: ["active", "past_due", "canceled"],
  canceled: [],
};

export function canTransition(from: SubscriptionStatus, to: SubscriptionStatus): boolean {
  return SUBSCRIPTION_TRANSITIONS[from].includes(to);
}

export class InvalidSubscriptionTransitionError extends Error {
  constructor(
    readonly from: SubscriptionStatus,
    readonly to: SubscriptionStatus,
  ) {
    super(`Invalid subscription transition: ${from} -> ${to}`);
    this.name = "InvalidSubscriptionTransitionError";
  }
}

export function assertTransition(from: SubscriptionStatus, to: SubscriptionStatus): void {
  if (!canTransition(from, to)) {
    throw new InvalidSubscriptionTransitionError(from, to);
  }
}
