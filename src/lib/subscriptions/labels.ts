import type { SubscriptionStatus } from "@/db/schema";

/**
 * What people see. "frozen" is not a billing status: it is an active
 * subscription inside a freeze window. The texts are the "status" messages.
 */
export type DisplayStatus = SubscriptionStatus | "frozen";

export const DISPLAY_STATUSES = ["active", "frozen", "past_due", "paused", "canceled"] as const satisfies DisplayStatus[];
