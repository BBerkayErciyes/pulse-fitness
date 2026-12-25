import { sql } from "drizzle-orm";
import type { Tx } from "@/db";

// Transaction-scoped advisory locks: released on commit or rollback, and safe
// behind Supabase's transaction pooler (session locks are not).

/** Serializes everything that reads a subscription from Stripe and writes it here. */
export const lockSubscription = (tx: Tx, stripeSubscriptionId: string) =>
  tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`subscription:${stripeSubscriptionId}`}, 0))`);

/** Serializes freeze requests of one member, so the yearly quota holds. */
export const lockFreezeQuota = (tx: Tx, userId: string) =>
  tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`freeze:${userId}`}, 0))`);

/** Serializes gate decisions for one member. */
export const lockEntry = (tx: Tx, userId: string) =>
  tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`entry:${userId}`}, 0))`);

/** Serializes checkout and account deletion for one member. */
export const lockBilling = (tx: Tx, userId: string) =>
  tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`billing:${userId}`}, 0))`);
