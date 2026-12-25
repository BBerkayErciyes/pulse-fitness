"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { getDb } from "@/db";
import { subscriptions } from "@/db/schema";
import { recordManualBypass } from "@/lib/access/manual-bypass";
import { authorizeAction } from "@/lib/admin/auth";
import { freezeSubscription, unfreezeSubscription } from "@/lib/subscriptions/freeze";
import { isFreezeDays } from "@/lib/subscriptions/freeze-rules";
import { ADMIN_ACCESS_REASON_LABELS } from "@/lib/subscriptions/labels";
import { applySubscriptionChange, type ActionResult } from "@/lib/subscriptions/stripe-actions";

export type CancelMode = "now" | "period_end";
export type AdminActionResult = ActionResult;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (value: unknown): value is string => typeof value === "string" && UUID_RE.test(value);
const FORBIDDEN: AdminActionResult = { ok: false, message: "Bu işlem için yetkin yok." };

// Server Actions are public POST endpoints: every action re-checks the role
// itself and trusts only our own row ids from the client. Subscription
// changes are admin-only; staff may only record manual entries.
async function loadSubscription(subscriptionId: unknown) {
  if (!isUuid(subscriptionId)) return null;
  const [row] = await getDb()
    .select({
      stripeSubscriptionId: subscriptions.stripeSubscriptionId,
      status: subscriptions.status,
      cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
      userId: subscriptions.userId,
    })
    .from(subscriptions)
    .where(eq(subscriptions.id, subscriptionId));
  return row ?? null;
}

export async function cancelMemberSubscription(subscriptionId: string, mode: CancelMode): Promise<AdminActionResult> {
  const admin = await authorizeAction("admin");
  if (!admin) return FORBIDDEN;
  if (mode !== "now" && mode !== "period_end") return { ok: false, message: "Geçersiz iptal türü." };

  const row = await loadSubscription(subscriptionId);
  if (!row) return { ok: false, message: "Abonelik bulunamadı." };
  if (row.status === "canceled") return { ok: false, message: "Bu abonelik zaten iptal edilmiş." };
  if (mode === "period_end" && row.cancelAtPeriodEnd) {
    return { ok: false, message: "Bu abonelik zaten dönem sonunda bitecek şekilde ayarlı." };
  }

  // Recorded on the Stripe subscription, which doubles as the audit trail.
  const cancellation_details = { comment: `Pulse admin panel: canceled by admin ${admin.id}` };
  console.info(`[admin] ${admin.id} cancels ${row.stripeSubscriptionId} (user ${row.userId}, mode=${mode})`);

  const failure = await applySubscriptionChange(
    (stripe) =>
      mode === "now"
        ? stripe.subscriptions.cancel(row.stripeSubscriptionId, { cancellation_details })
        : stripe.subscriptions.update(row.stripeSubscriptionId, { cancel_at_period_end: true, cancellation_details }),
    row.stripeSubscriptionId,
  );

  refresh();
  if (failure) return failure;
  return {
    ok: true,
    message: mode === "now" ? "Abonelik hemen iptal edildi." : "Abonelik dönem sonunda sona erecek.",
  };
}

export async function resumeMemberSubscription(subscriptionId: string): Promise<AdminActionResult> {
  const admin = await authorizeAction("admin");
  if (!admin) return FORBIDDEN;

  const row = await loadSubscription(subscriptionId);
  if (!row) return { ok: false, message: "Abonelik bulunamadı." };
  if (row.status === "canceled" || !row.cancelAtPeriodEnd) {
    return { ok: false, message: "Geri alınacak planlanmış bir iptal yok." };
  }

  console.info(`[admin] ${admin.id} resumes ${row.stripeSubscriptionId} (user ${row.userId})`);
  const failure = await applySubscriptionChange(
    async (stripe) => {
      // A cancellation booked as a date is cleared through its own field.
      const current = await stripe.subscriptions.retrieve(row.stripeSubscriptionId);
      return stripe.subscriptions.update(
        row.stripeSubscriptionId,
        current.cancel_at_period_end ? { cancel_at_period_end: false } : { cancel_at: "" },
      );
    },
    row.stripeSubscriptionId,
  );

  refresh();
  return failure ?? { ok: true, message: "Planlanmış iptal geri alındı." };
}

/** Admins may freeze any plan; the yearly quota of the member still applies. */
export async function freezeMemberSubscription(subscriptionId: string, days: number): Promise<AdminActionResult> {
  const admin = await authorizeAction("admin");
  if (!admin) return FORBIDDEN;
  if (!isFreezeDays(days)) return { ok: false, message: "Geçersiz dondurma süresi." };
  if (!isUuid(subscriptionId)) return { ok: false, message: "Abonelik bulunamadı." };

  console.info(`[admin] ${admin.id} freezes subscription ${subscriptionId} for ${days} days`);
  const result = await freezeSubscription({ subscriptionId, days, actorId: admin.id });
  refresh();
  return result;
}

export async function unfreezeMemberSubscription(subscriptionId: string): Promise<AdminActionResult> {
  const admin = await authorizeAction("admin");
  if (!admin) return FORBIDDEN;
  if (!isUuid(subscriptionId)) return { ok: false, message: "Abonelik bulunamadı." };

  console.info(`[admin] ${admin.id} unfreezes subscription ${subscriptionId}`);
  const result = await unfreezeSubscription(subscriptionId);
  refresh();
  return result;
}

/** Front desk: let a member in by hand (turnstile fault, forgotten phone). */
export async function manualBypass(userId: string, note: string): Promise<AdminActionResult> {
  const actor = await authorizeAction("staff");
  if (!actor) return FORBIDDEN;
  if (!isUuid(userId)) return { ok: false, message: "Üye bulunamadı." };

  const result = await recordManualBypass({ userId, actorId: actor.id, note: typeof note === "string" ? note : null });
  if (!result.ok) {
    if (result.reason === "duplicate") return { ok: false, message: "Bu üye için az önce giriş kaydedildi." };
    if (result.reason === "user_not_found") return { ok: false, message: "Üye bulunamadı." };
    const why = (result.detail && ADMIN_ACCESS_REASON_LABELS[result.detail]) ?? "Üyelik aktif değil";
    return { ok: false, message: `Manuel geçiş yapılamaz: ${why}.` };
  }

  console.info(`[admin] ${actor.role} ${actor.id} manual bypass for user ${userId}`);
  refresh();
  return { ok: true, message: `${result.fullName} için manuel geçiş kaydedildi.` };
}
