"use server";

import { localePath } from "@/i18n/config";
import { getActionLocale } from "@/i18n/action-locale";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect(localePath(await getActionLocale(), "/login"));
}
