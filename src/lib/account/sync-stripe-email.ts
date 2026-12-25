import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { getStripe } from "@/lib/stripe";

/** Receipts go to the Stripe customer's address, so it follows the account. Best effort. */
export async function syncStripeEmail(userId: string, email: string): Promise<void> {
  try {
    const [user] = await getDb().select({ customer: users.stripeCustomerId }).from(users).where(eq(users.id, userId));
    if (user?.customer) await getStripe().customers.update(user.customer, { email });
  } catch (err) {
    console.error(`[account] Stripe e-mail of ${userId} not updated:`, err instanceof Error ? err.message : err);
  }
}
