"use server";

import { and, eq, ne } from "drizzle-orm";
import { refresh } from "next/cache";
import { getDb } from "@/db";
import { subscriptions } from "@/db/schema";
import { getPlanInfo } from "@/lib/subscriptions/dashboard";
import { freezeSubscription, planAllowsSelfFreeze, unfreezeSubscription } from "@/lib/subscriptions/freeze";
import { isFreezeDays } from "@/lib/subscriptions/freeze-rules";
import type { ActionResult } from "@/lib/subscriptions/stripe-actions";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// The member's own live subscription, looked up from the verified session —
// the client never names a subscription, so nobody can freeze someone else's.
async function ownLiveSubscription() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return null;
  const [row] = await getDb()
    .select({ id: subscriptions.id, userId: subscriptions.userId, planId: subscriptions.planId })
    .from(subscriptions)
    .where(and(eq(subscriptions.userId, userId), ne(subscriptions.status, "canceled")));
  return row ?? null;
}

async function selfFreezeRefusal(planId: string): Promise<ActionResult | null> {
  const plan = await getPlanInfo(planId);
  if (!plan.found) return { ok: false, message: "Paket bilgin şu an okunamadı. Biraz sonra tekrar dene." };
  if (planAllowsSelfFreeze(plan)) return null;
  return { ok: false, message: "Dondurma hakkı yıllık pakete özel. Yardım için salon görevlisine başvurabilirsin." };
}

export async function freezeMySubscription(days: number): Promise<ActionResult> {
  if (!isFreezeDays(days)) return { ok: false, message: "Geçersiz dondurma süresi." };
  const sub = await ownLiveSubscription();
  if (!sub) return { ok: false, message: "Aktif bir üyeliğin bulunmuyor." };
  const refusal = await selfFreezeRefusal(sub.planId);
  if (refusal) return refusal;

  console.info(`[freeze] member ${sub.userId} freezes subscription ${sub.id} for ${days} days`);
  const result = await freezeSubscription({ subscriptionId: sub.id, days, actorId: null });
  refresh();
  return result;
}

export async function unfreezeMySubscription(): Promise<ActionResult> {
  const sub = await ownLiveSubscription();
  if (!sub) return { ok: false, message: "Aktif bir üyeliğin bulunmuyor." };
  const refusal = await selfFreezeRefusal(sub.planId);
  if (refusal) return refusal;

  console.info(`[freeze] member ${sub.userId} unfreezes subscription ${sub.id}`);
  const result = await unfreezeSubscription(sub.id);
  refresh();
  return result;
}
