import { and, eq, ne } from "drizzle-orm";
import { getDb, type DbOrTx } from "@/db";
import { subscriptions, users } from "@/db/schema";
import { toLocale, type Locale } from "@/i18n/config";
import { latestFreezeJoin, toFreezeWindow } from "@/lib/subscriptions/freeze-query";
import { evaluateAccess, type AccessDenial } from "./rules";

export type AccessEligibility =
  | { eligible: true; userId: string; firstName: string; fullName: string; locale: Locale }
  | { eligible: false; reason: "user_not_found" | AccessDenial; locale?: Locale };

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
      locale: users.locale,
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
  const locale = toLocale(row.locale);
  const verdict = evaluateAccess(row.subscription && { ...row.subscription, freeze: toFreezeWindow(row) }, now);
  if (!verdict.allowed) return { eligible: false, reason: verdict.reason, locale };

  const fullName = `${row.firstName} ${row.lastName}`.trim();
  return { eligible: true, userId, firstName: row.firstName, fullName, locale };
}
