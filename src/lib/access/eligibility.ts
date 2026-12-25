import { and, eq, ne } from "drizzle-orm";
import { getDb, type DbOrTx } from "@/db";
import { subscriptions, users } from "@/db/schema";
import { latestFreezeJoin, toFreezeWindow } from "@/lib/subscriptions/freeze-query";
import { evaluateAccess, type AccessDenial } from "./rules";

export type AccessEligibility =
  | { eligible: true; userId: string; firstName: string; fullName: string }
  | { eligible: false; reason: "user_not_found" | AccessDenial };

/** Reads the member's live subscription from the database and applies the entry rules. */
export async function checkAccessEligibility(
  userId: string,
  db: DbOrTx = getDb(),
  now = new Date(),
): Promise<AccessEligibility> {
  const freeze = latestFreezeJoin(db);
  const [row] = await db
    .select({
      firstName: users.firstName,
      lastName: users.lastName,
      subscription: {
        status: subscriptions.status,
        currentPeriodEnd: subscriptions.currentPeriodEnd,
        cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
        pastDueSince: subscriptions.pastDueSince,
      },
      frozenFrom: freeze.frozenFrom,
      frozenUntil: freeze.frozenUntil,
    })
    .from(users)
    .leftJoin(subscriptions, and(eq(subscriptions.userId, users.id), ne(subscriptions.status, "canceled")))
    .leftJoin(freeze, eq(freeze.subscriptionId, subscriptions.id))
    .where(eq(users.id, userId));

  if (!row) return { eligible: false, reason: "user_not_found" };
  const verdict = evaluateAccess(row.subscription && { ...row.subscription, freeze: toFreezeWindow(row) }, now);
  if (!verdict.allowed) return { eligible: false, reason: verdict.reason };

  const fullName = `${row.firstName} ${row.lastName}`.trim();
  return { eligible: true, userId, firstName: row.firstName, fullName };
}
