import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { isLocale } from "@/i18n/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Remembers the language a signed-in member switched to. It is stored twice:
 * public.users for our own e-mails and the gate display, the auth metadata for
 * the e-mails Supabase sends (supabase/templates).
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { locale?: unknown } | null;
  const locale = body?.locale;
  if (!isLocale(locale)) return Response.json({ error: "invalid_locale" }, { status: 400, headers: NO_STORE });

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  // Visitors switch languages too; there is just nothing to store.
  if (!userId) return new Response(null, { status: 204, headers: NO_STORE });

  await getDb().update(users).set({ locale }).where(eq(users.id, userId));
  const { error } = await supabase.auth.updateUser({ data: { locale } });
  if (error) console.error("[locale] auth metadata not updated:", error.code, error.message);
  return new Response(null, { status: 204, headers: NO_STORE });
}
