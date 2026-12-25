import { createClient } from "@supabase/supabase-js";
import { hitRateLimit } from "@/lib/rate-limit";

export type ReauthResult = "ok" | "wrong_password" | "rate_limited" | "unavailable";

/**
 * Checks the current password before a sensitive change, so an unlocked phone
 * or a stolen session is not enough. Uses a separate client without storage:
 * the member's own session is not touched, and the one created here is ended.
 */
export async function reauthenticate(userId: string, email: string, password: string): Promise<ReauthResult> {
  if (!(await hitRateLimit("reauthenticate", userId))) return "rate_limited";
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) return error.code === "invalid_credentials" ? "wrong_password" : "unavailable";
  if (data.user.id !== userId) return "wrong_password";
  await client.auth.signOut({ scope: "local" });
  return "ok";
}
