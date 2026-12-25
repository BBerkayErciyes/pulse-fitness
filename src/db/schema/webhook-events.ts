import { index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { webhookEventStatus } from "./enums";

// Idempotency ledger. An event id is claimed before it is handled; a processed
// event is never handled again, a failed one may be retried.
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: text("event_id").notNull().unique(),
    type: text("type").notNull(),
    status: webhookEventStatus("status").notNull().default("received"),
    // Object ids only, never the full event: Stripe payloads carry personal data.
    payload: jsonb("payload"),
    attempts: integer("attempts").notNull().default(1),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => [index("webhook_events_status_idx").on(t.status)],
);

export type WebhookEvent = typeof webhookEvents.$inferSelect;
export type NewWebhookEvent = typeof webhookEvents.$inferInsert;
