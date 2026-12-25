import type { SubscriptionStatus } from "@/db/schema";

// Pure freeze arithmetic and rules. All limits and dates are decided here.

const DAY_MS = 24 * 60 * 60 * 1000;

/** Most days a member can be frozen within any 365 days. */
export const FREEZE_MAX_DAYS_PER_YEAR = 30;
const FREEZE_WINDOW_DAYS = 365;

export interface FreezeWindow {
  frozenFrom: Date;
  frozenUntil: Date;
}

/** Whole days between 1 and the yearly maximum. */
export const isFreezeDays = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= FREEZE_MAX_DAYS_PER_YEAR;

export const addDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY_MS);

/** The start is inclusive, the end exclusive. */
export const isFrozenAt = (freeze: FreezeWindow | null, now: Date): boolean =>
  freeze !== null && freeze.frozenFrom <= now && now < freeze.frozenUntil;

/**
 * Days still available. A started day counts as a whole day against the
 * quota, per freeze, and only the part of a freeze that falls inside the last
 * 365 days counts.
 */
export function remainingFreezeDays(history: readonly FreezeWindow[], now: Date): number {
  const windowStart = now.getTime() - FREEZE_WINDOW_DAYS * DAY_MS;
  const used = history.reduce((sum, f) => {
    const from = Math.max(f.frozenFrom.getTime(), windowStart);
    return sum + Math.max(0, Math.ceil((f.frozenUntil.getTime() - from) / DAY_MS));
  }, 0);
  return Math.max(0, FREEZE_MAX_DAYS_PER_YEAR - used);
}

/** Renewal moves by exactly the length of the freeze. */
export const extendedPeriodEnd = (basePeriodEnd: Date, freeze: FreezeWindow): Date =>
  new Date(basePeriodEnd.getTime() + (freeze.frozenUntil.getTime() - freeze.frozenFrom.getTime()));

export interface FreezableSubscription {
  status: SubscriptionStatus;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: Date;
}

/** Why this subscription cannot be frozen now, as a message; null when it can. */
export function freezeBlocker(sub: FreezableSubscription, current: FreezeWindow | null, now: Date): string | null {
  if (sub.status === "paused" || isFrozenAt(current, now)) return "Üyelik zaten dondurulmuş.";
  if (sub.status !== "active") return "Yalnızca aktif bir üyelik dondurulabilir.";
  if (sub.cancelAtPeriodEnd) return "Dönem sonunda bitecek bir üyelik dondurulamaz.";
  // Between the period end and the renewal event there is no date to extend.
  if (sub.currentPeriodEnd <= now) return "Üyeliğin şu an yenileniyor. Biraz sonra tekrar dene.";
  return null;
}

// ---------------------------------------------------------------------------
// The freeze is also written to the Stripe subscription's metadata. Whoever
// reads the subscription next (webhook, reconciliation) can therefore finish a
// freeze whose database write was lost.
// ---------------------------------------------------------------------------

export interface FreezeRecord extends FreezeWindow {
  id: string;
  requestedDays: number;
  basePeriodEnd: Date;
}

const toUnix = (date: Date) => Math.floor(date.getTime() / 1000);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function freezeToMetadata(freeze: FreezeRecord): Record<string, string> {
  return {
    freeze_id: freeze.id,
    freeze_days: String(freeze.requestedDays),
    freeze_from: String(toUnix(freeze.frozenFrom)),
    freeze_until: String(toUnix(freeze.frozenUntil)),
    freeze_base_period_end: String(toUnix(freeze.basePeriodEnd)),
  };
}

/** Null when there is no freeze, or when somebody edited it into nonsense. */
export function freezeFromMetadata(metadata: Record<string, string>): FreezeRecord | null {
  const id = metadata.freeze_id;
  if (!id || !UUID_RE.test(id)) return null;
  const [days, from, until, base] = [
    metadata.freeze_days,
    metadata.freeze_from,
    metadata.freeze_until,
    metadata.freeze_base_period_end,
  ].map(Number);
  if (!isFreezeDays(days) || ![from, until, base].every((n) => Number.isSafeInteger(n) && n! > 0)) return null;
  if (until! < from! || until! - from! > days * 86_400) return null;
  return {
    id,
    requestedDays: days,
    frozenFrom: new Date(from! * 1000),
    frozenUntil: new Date(until! * 1000),
    basePeriodEnd: new Date(base! * 1000),
  };
}
