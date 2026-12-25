"use server";

import { notice, type Notice } from "@/i18n/translate";
import { localePath } from "@/i18n/config";
import { getActionLocale } from "@/i18n/action-locale";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { deleteAccount } from "@/lib/account/delete-account";
import { reauthenticate, type ReauthResult } from "@/lib/account/reauthenticate";
import { parseProfileInput, PASSWORD_MIN_LENGTH, type ProfileField } from "@/lib/profile/validation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ProfileFormState = {
  status: "idle" | "success" | "error";
  message?: Notice;
  errors?: Partial<Record<ProfileField, Notice>>;
  /** What the member typed, so a failed submit does not wipe the form. */
  values?: { firstName: string; lastName: string; phone: string };
};

export async function updateProfile(_prev: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  const raw = {
    firstName: String(formData.get("firstName") ?? ""),
    lastName: String(formData.get("lastName") ?? ""),
    phone: String(formData.get("phone") ?? ""),
  };

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) {
    return { status: "error", message: notice("signedOut"), values: raw };
  }

  const parsed = parseProfileInput(raw);
  if (!parsed.ok) {
    return { status: "error", message: notice("checkFields"), errors: parsed.errors, values: raw };
  }

  // Written with the member's own JWT on purpose: RLS (users_update_own) and
  // the column grant limit this to their row and to these three columns, so
  // nothing here can touch role or billing fields.
  const { data: updated, error } = await supabase
    .from("users")
    .update({ first_name: parsed.values.firstName, last_name: parsed.values.lastName, phone: parsed.values.phone })
    .eq("id", userId)
    .select("id");
  if (error || updated.length !== 1) {
    console.error("[profile] update failed:", error ?? "no row updated");
    return { status: "error", message: notice("profileNotSaved"), values: raw };
  }

  refresh();
  return { status: "success", message: notice("profileSaved") };
}

export type SecurityFormState = { status: "idle" | "success" | "error"; message?: Notice };

const failed = (message: Notice): SecurityFormState => ({ status: "error", message });
const SIGNED_OUT = failed(notice("signedOut"));
const REAUTH_ERRORS: Record<Exclude<ReauthResult, "ok">, Notice> = {
  wrong_password: notice("wrongPassword"),
  rate_limited: notice("reauthLimited"),
  unavailable: notice("reauthUnavailable"),
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Member = {
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
  user: { id: string; email: string };
};

/** The signed-in member, after checking the password typed into the form. */
async function reauthenticatedMember(formData: FormData): Promise<Member | { error: SecurityFormState }> {
  const supabase = await createSupabaseServerClient();
  // getUser() asks the auth server, so the address is current even if the JWT is older.
  const { data } = await supabase.auth.getUser();
  if (!data.user?.email) return { error: SIGNED_OUT };
  const result = await reauthenticate(data.user.id, data.user.email, String(formData.get("currentPassword") ?? ""));
  if (result !== "ok") return { error: failed(REAUTH_ERRORS[result]) };
  return { supabase, user: { id: data.user.id, email: data.user.email } };
}

export async function changeEmail(_prev: SecurityFormState, formData: FormData): Promise<SecurityFormState> {
  const email = String(formData.get("newEmail") ?? "").trim();
  if (!EMAIL_RE.test(email)) return failed(notice("invalidEmail"));
  const member = await reauthenticatedMember(formData);
  if ("error" in member) return member.error;
  if (email.toLowerCase() === member.user.email.toLowerCase()) return failed(notice("sameEmail"));

  const { error } = await member.supabase.auth.updateUser({ email });
  // An address that is already taken gets the same answer as a free one, so
  // the form does not reveal who is a member.
  if (error && error.code !== "email_exists") {
    if (error.status === 429) return failed(notice("tooManyAttempts"));
    console.error("[profile] e-mail change failed:", error.code, error.message);
    return failed(notice("emailChangeFailed"));
  }
  return {
    status: "success",
    message: notice("emailChangeSent"),
  };
}

export async function changePassword(_prev: SecurityFormState, formData: FormData): Promise<SecurityFormState> {
  const password = String(formData.get("newPassword") ?? "");
  if (password.length < PASSWORD_MIN_LENGTH) return failed(notice("passwordTooShort", { min: PASSWORD_MIN_LENGTH }));
  if (password !== String(formData.get("confirmPassword") ?? "")) return failed(notice("passwordMismatch"));
  const member = await reauthenticatedMember(formData);
  if ("error" in member) return member.error;

  const { error } = await member.supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "same_password") return failed(notice("samePassword"));
    if (error.code === "weak_password") return failed(notice("weakPassword"));
    console.error("[profile] password change failed:", error.code, error.message);
    return failed(notice("passwordNotChanged"));
  }
  // Whoever knew the old password should not stay signed in elsewhere.
  await member.supabase.auth.signOut({ scope: "others" });
  return { status: "success", message: notice("passwordChanged") };
}

export async function deleteMyAccount(_prev: SecurityFormState, formData: FormData): Promise<SecurityFormState> {
  if (formData.get("confirm") !== "on") return failed(notice("tickToContinue"));
  const member = await reauthenticatedMember(formData);
  if ("error" in member) return member.error;

  const result = await deleteAccount(member.user.id);
  if (!result.ok) {
    if (result.reason === "staff_account") return failed(notice("staffAccount"));
    if (result.reason === "billing_failed") return failed(notice("deleteBillingFailed"));
    return SIGNED_OUT;
  }
  console.info(`[profile] account ${member.user.id} deleted by its owner`);
  await member.supabase.auth.signOut({ scope: "local" });
  redirect(localePath(await getActionLocale(), "/login?deleted=1"));
}
