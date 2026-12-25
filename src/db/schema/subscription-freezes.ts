import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { subscriptions } from "./subscriptions";
import { users } from "./users";

// One row per membership freeze. Entry is refused between frozen_from and
// frozen_until. The renewal date moves by the same length in Stripe
// (docs/adr/0002-freeze-with-trial-end.md).
//
// pending: recorded here, not yet confirmed by Stripe. Never blocks entry.
// applied: Stripe has moved the renewal date; the window is in force.
export const subscriptionFreezes = pgTable(
  "subscription_freezes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subscriptionId: uuid("subscription_id")
      .notNull()
      .references(() => subscriptions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status", { enum: ["pending", "applied"] })
      .notNull()
      .default("pending"),
    requestedDays: integer("requested_days").notNull(),
    frozenFrom: timestamp("frozen_from", { withTimezone: true }).notNull(),
    // Moved back to the moment of unfreezing when a freeze ends early.
    frozenUntil: timestamp("frozen_until", { withTimezone: true }).notNull(),
    // Renewal date before the freeze; the new one is counted from here.
    basePeriodEnd: timestamp("base_period_end", { withTimezone: true }).notNull(),
    // Admin who froze on the member's behalf; null for a self-service freeze.
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("subscription_freezes_user_id_idx").on(t.userId, t.frozenFrom),
    index("subscription_freezes_subscription_id_idx").on(t.subscriptionId),
    uniqueIndex("subscription_freezes_one_pending_idx")
      .on(t.subscriptionId)
      .where(sql`${t.status} = 'pending'`),
    check("subscription_freezes_status_chk", sql`${t.status} IN ('pending', 'applied')`),
    check("subscription_freezes_days_chk", sql`${t.requestedDays} BETWEEN 1 AND 30`),
    check("subscription_freezes_window_chk", sql`${t.frozenUntil} >= ${t.frozenFrom}`),
  ],
);

export type SubscriptionFreeze = typeof subscriptionFreezes.$inferSelect;
