import { sql } from "drizzle-orm";
import { check, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { authUsers } from "drizzle-orm/supabase";
import { LOCALES } from "../../i18n/config";
import { userRole } from "./enums";

// Profile row for a Supabase auth user. The primary key IS the auth.users id,
// so a profile can never exist without its auth identity.
export const users = pgTable(
  "users",
  {
  id: uuid("id")
    .primaryKey()
    .references(() => authUsers.id, { onDelete: "cascade" }),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  phone: text("phone"),
  // Language of e-mails and gate messages. Pages take theirs from the URL.
  locale: text("locale", { enum: LOCALES }).notNull().default("en"),
  role: userRole("role").notNull().default("member"),
  stripeCustomerId: text("stripe_customer_id").unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
  },
  (t) => [
    // Members can write these columns directly through PostgREST, so the limits
    // of lib/profile/validation.ts are repeated here.
    check(
      "users_name_length_chk",
      sql`char_length(${t.firstName}) <= 50 AND char_length(${t.lastName}) <= 50`,
    ),
    check("users_locale_chk", sql`${t.locale} IN ('en', 'tr')`),
    check("users_phone_format_chk", sql`${t.phone} IS NULL OR ${t.phone} ~ '^\\+[1-9][0-9]{7,14}$'`),
  ],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
