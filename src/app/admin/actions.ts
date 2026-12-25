"use server";

import { and, eq, isNull } from "drizzle-orm";
import { refresh } from "next/cache";
import { getDb } from "@/db";
import { gateDevices, subscriptions, webhookEvents } from "@/db/schema";
import { hashGateKey, newGateKey } from "@/lib/access/gate-auth";
import { recordManualBypass } from "@/lib/access/manual-bypass";
import { authorizeAction } from "@/lib/admin/auth";
import { freezeSubscription, unfreezeSubscription } from "@/lib/subscriptions/freeze";
import { isFreezeDays } from "@/lib/subscriptions/freeze-rules";
import { ADMIN_ACCESS_REASON_LABELS } from "@/lib/subscriptions/labels";
import { applySubscriptionChange, type ActionResult } from "@/lib/subscriptions/stripe-actions";
import { isUuid } from "@/lib/uuid";
import { processEvent, type EventRef } from "@/lib/webhooks/process-stripe-event";

export type CancelMode = "now" | "period_end";
export type AdminActionResult = ActionResult;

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
    const why = ADMIN_ACCESS_REASON_LABELS[result.reason] ?? "Üyelik aktif değil";
    return { ok: false, message: `Manuel geçiş yapılamaz: ${why}.` };
  }

  console.info(`[admin] ${actor.role} ${actor.id} manual bypass for user ${userId}`);
  refresh();
  return { ok: true, message: `${result.fullName} için manuel geçiş kaydedildi.` };
}

/** The key is returned once and never stored in readable form. */
export async function createGateDevice(name: string): Promise<{ ok: true; key: string } | { ok: false; message: string }> {
  const admin = await authorizeAction("admin");
  if (!admin) return { ok: false, message: FORBIDDEN.message };
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (!/^[\p{L}\p{N} _-]{2,40}$/u.test(trimmed)) {
    return { ok: false, message: "Ad 2-40 karakter olmalı; harf, rakam, boşluk ve tire içerebilir." };
  }
  const key = newGateKey();
  const [created] = await getDb()
    .insert(gateDevices)
    .values({ name: trimmed, keyHash: hashGateKey(key), createdBy: admin.id })
    .returning({ id: gateDevices.id });
  console.info(`[admin] ${admin.id} creates gate device ${created!.id}`);
  refresh();
  return { ok: true, key };
}

export async function revokeGateDevice(id: string): Promise<AdminActionResult> {
  const admin = await authorizeAction("admin");
  if (!admin) return FORBIDDEN;
  if (!isUuid(id)) return { ok: false, message: "Turnike bulunamadı." };
  console.info(`[admin] ${admin.id} revokes gate device ${id}`);
  await getDb().update(gateDevices).set({ revokedAt: new Date() }).where(and(eq(gateDevices.id, id), isNull(gateDevices.revokedAt)));
  refresh();
  return { ok: true, message: "Anahtar iptal edildi." };
}

export async function retryWebhookEvent(id: string): Promise<AdminActionResult> {
  const admin = await authorizeAction("admin");
  if (!admin) return FORBIDDEN;
  if (!isUuid(id)) return { ok: false, message: "Olay bulunamadı." };
  const [event] = await getDb()
    .select({ eventId: webhookEvents.eventId, type: webhookEvents.type, payload: webhookEvents.payload })
    .from(webhookEvents)
    .where(and(eq(webhookEvents.id, id), eq(webhookEvents.status, "failed")));
  if (!event) return { ok: false, message: "Olay bulunamadı ya da zaten işlendi." };

  console.info(`[admin] ${admin.id} retries webhook event ${event.eventId}`);
  try {
    const outcome = await processEvent(event.eventId, event.type, (event.payload ?? {}) as EventRef);
    refresh();
    return outcome === "processed"
      ? { ok: true, message: "Olay işlendi." }
      : { ok: false, message: "Olay yine işlenemedi; hata aşağıda güncellendi." };
  } catch (err) {
    console.error("[admin] webhook retry failed:", err);
    return { ok: false, message: "Ödeme sistemine ulaşılamadı. Biraz sonra tekrar dene." };
  }
}
