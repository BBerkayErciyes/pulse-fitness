import { and, eq, gt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { lockEntry } from "@/db/locks";
import { accessLogs } from "@/db/schema";
import { hasAllConsents } from "@/lib/legal/consents";
import { checkAccessEligibility } from "./eligibility";
import type { AccessDenial } from "./rules";

export const MANUAL_GATE_ID = "manual";
export const MANUAL_NOTE_MAX_LENGTH = 200;
// A second manual entry for the same member this soon is almost certainly a
// double click, not a second visit.
const DUPLICATE_WINDOW_SECONDS = 60;

export type ManualBypassResult =
  | { ok: true; fullName: string }
  | { ok: false; reason: "user_not_found" | "duplicate" | "consents_required" | AccessDenial };

/**
 * Records a staff-initiated entry (broken turnstile, forgotten phone). The
 * member needs a valid subscription and the current consents, exactly as for
 * a QR code. Logged as granted with reason "manual_bypass", the acting staff
 * member and an optional note.
 *
 * This only writes the audit record; the turnstile itself is opened by staff
 * on site (there is no server -> gate command channel).
 */
export async function recordManualBypass(input: {
  userId: string;
  actorId: string;
  note: string | null;
}): Promise<ManualBypassResult> {
  return getDb().transaction(async (tx): Promise<ManualBypassResult> => {
    await lockEntry(tx, input.userId);
    const eligibility = await checkAccessEligibility(input.userId, tx);
    if (!eligibility.eligible) return { ok: false, reason: eligibility.reason };
    // The health declaration also covers people let in at the desk.
    if (!(await hasAllConsents(input.userId, tx))) return { ok: false, reason: "consents_required" };

    const [recent] = await tx
      .select({ id: accessLogs.id })
      .from(accessLogs)
      .where(
        and(
          eq(accessLogs.userId, input.userId),
          eq(accessLogs.granted, true),
          gt(accessLogs.createdAt, sql`now() - make_interval(secs => ${DUPLICATE_WINDOW_SECONDS})`),
        ),
      )
      .limit(1);
    if (recent) return { ok: false, reason: "duplicate" };

    await tx.insert(accessLogs).values({
      userId: input.userId,
      granted: true,
      reason: "manual_bypass",
      gateId: MANUAL_GATE_ID,
      actorId: input.actorId,
      note: input.note?.trim().slice(0, MANUAL_NOTE_MAX_LENGTH) || null,
    });
    return { ok: true, fullName: eligibility.fullName };
  });
}
