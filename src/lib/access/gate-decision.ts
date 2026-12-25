import { and, eq, gt, isNotNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { lockEntry } from "@/db/locks";
import { accessLogs } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { checkAccessEligibility } from "./eligibility";
import { REENTRY_BLOCK_SECONDS, type AccessDenial } from "./rules";
import { verifyAccessToken } from "./token";

export const MAX_TOKEN_LENGTH = 2048;
export const MAX_GATE_ID_LENGTH = 64;

export type DenyReason =
  | "token_expired"
  | "invalid_token"
  | "token_already_used"
  | "recent_entry"
  | "user_not_found"
  | AccessDenial;

/** `locale` is the member's language; absent when the member is not known. */
export type GateDecision =
  | { granted: true; userId: string; firstName: string; fullName: string; locale: Locale }
  | { granted: false; reason: DenyReason; locale?: Locale };

/**
 * The single entry decision shared by every gate endpoint. Every outcome,
 * granted or not, is written to access_logs before returning.
 *
 *  1. Verify the QR JWT (signature, issuer/audience, 30 s expiry).
 *  2. Re-check the member's subscription in the database at this instant (see
 *     rules.ts), so a QR issued just before a cancellation does not open.
 *  3. Grant at most once per token. The partial unique index on
 *     access_logs(token_id) WHERE granted backs this up in the database.
 *  4. Refuse a second entry of the same member within REENTRY_BLOCK_SECONDS:
 *     without it, a member could pass fresh codes to friends one by one.
 *
 * Steps 2-4 run under a per-member lock, so two codes scanned at two gates in
 * the same instant cannot both pass step 4.
 */
export async function decideGateEntry(token: string, gateId: string | null): Promise<GateDecision> {
  const verified = await verifyAccessToken(token);
  if (!verified.ok) {
    await getDb().insert(accessLogs).values({ gateId, granted: false, reason: verified.reason });
    return { granted: false, reason: verified.reason };
  }
  const { userId, tokenId } = verified;

  return getDb().transaction(async (tx): Promise<GateDecision> => {
    await lockEntry(tx, userId);

    const refuse = async (reason: DenyReason, locale?: Locale): Promise<GateDecision> => {
      await tx
        .insert(accessLogs)
        .values({ userId: reason === "user_not_found" ? null : userId, tokenId, gateId, granted: false, reason });
      return { granted: false, reason, ...(locale && { locale }) };
    };

    const eligibility = await checkAccessEligibility(userId, tx);
    if (!eligibility.eligible) return refuse(eligibility.reason, eligibility.locale);

    const [used] = await tx
      .select({ id: accessLogs.id })
      .from(accessLogs)
      .where(and(eq(accessLogs.tokenId, tokenId), eq(accessLogs.granted, true)))
      .limit(1);
    if (used) return refuse("token_already_used", eligibility.locale);

    // Manual entries have no token and do not count: they are the front desk's
    // way to override this very rule.
    const [recent] = await tx
      .select({ id: accessLogs.id })
      .from(accessLogs)
      .where(
        and(
          eq(accessLogs.userId, userId),
          eq(accessLogs.granted, true),
          isNotNull(accessLogs.tokenId),
          gt(accessLogs.createdAt, sql`now() - make_interval(secs => ${REENTRY_BLOCK_SECONDS})`),
        ),
      )
      .limit(1);
    if (recent) return refuse("recent_entry", eligibility.locale);

    await tx.insert(accessLogs).values({ userId, tokenId, gateId, granted: true });
    const { firstName, fullName, locale } = eligibility;
    return { granted: true, userId, firstName, fullName, locale };
  });
}
