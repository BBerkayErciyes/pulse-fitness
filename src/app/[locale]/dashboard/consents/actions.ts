"use server";

import { notice, type Notice } from "@/i18n/translate";
import { localePath, loginPath } from "@/i18n/config";
import { getActionLocale } from "@/i18n/action-locale";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { evidenceFromHeaders, getMissingConsents, recordConsents } from "@/lib/legal/consents";
import { consentFieldName } from "@/lib/legal/documents";
import { safeNextPath } from "@/lib/safe-next";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ConsentFormState = { error?: Notice };

export async function acceptConsents(_prev: ConsentFormState, formData: FormData): Promise<ConsentFormState> {
  const locale = await getActionLocale();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) redirect(loginPath(locale, "/dashboard/consents"));

  // Only the documents still missing for this user, at their current version.
  const missing = await getMissingConsents(userId);
  if (missing.some((d) => formData.get(consentFieldName(d.id)) !== "on")) {
    return { error: notice("consentsNeeded") };
  }
  await recordConsents(userId, missing, evidenceFromHeaders(await headers()));
  redirect(safeNextPath(formData.get("next"), localePath(locale, "/dashboard")));
}
