import { index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

// Fixed-window counters. One row per key; the window restarts in place.
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").primaryKey(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull().defaultNow(),
    count: integer("count").notNull().default(1),
  },
  (t) => [index("rate_limits_window_start_idx").on(t.windowStart)],
);
