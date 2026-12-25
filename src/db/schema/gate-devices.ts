import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./users";

// One key per turnstile, so a stolen or replaced controller can be cut off
// without touching the others. Only the SHA-256 of a key is stored.
export const gateDevices = pgTable(
  "gate_devices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Written to access_logs.gate_id; the device cannot choose its own name.
    name: text("name").notNull(),
    keyHash: text("key_hash").notNull().unique(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [index("gate_devices_created_at_idx").on(t.createdAt)],
);
