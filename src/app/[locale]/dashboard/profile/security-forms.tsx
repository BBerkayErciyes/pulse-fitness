"use client";

import { useNotice, useT } from "@/i18n/provider";
import { useActionState, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PASSWORD_MIN_LENGTH } from "@/lib/profile/validation";
import { cn } from "@/lib/utils";
import { changeEmail, changePassword, deleteMyAccount, type SecurityFormState } from "./actions";

const IDLE: SecurityFormState = { status: "idle" };

export function EmailForm() {
  const t = useT("profile");
  return (
    <SecurityForm action={changeEmail} submit={t("changeEmail")}>
      <Field id="newEmail" label={t("newEmail")} type="email" autoComplete="email" />
      <CurrentPassword id="emailCurrentPassword" />
    </SecurityForm>
  );
}

export function PasswordForm() {
  const t = useT("profile");
  return (
    <SecurityForm action={changePassword} submit={t("changePassword")}>
      <CurrentPassword id="passwordCurrentPassword" />
      <Field id="newPassword" label={t("newPassword")} type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} />
      <Field id="confirmPassword" label={t("repeatPassword")} type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} />
    </SecurityForm>
  );
}

export function DeleteAccountForm() {
  const t = useT("profile");
  return (
    <SecurityForm action={deleteMyAccount} submit={t("deleteAccount")} destructive>
      <CurrentPassword id="deleteCurrentPassword" />
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="confirm" required className="mt-0.5 size-4 accent-destructive" />
        {t("deleteConfirm")}
      </label>
    </SecurityForm>
  );
}

function SecurityForm({
  action,
  submit,
  destructive = false,
  children,
}: {
  action: (prev: SecurityFormState, formData: FormData) => Promise<SecurityFormState>;
  submit: string;
  destructive?: boolean;
  children: ReactNode;
}) {
  const common = useT("common");
  const tn = useNotice();
  const [state, formAction, pending] = useActionState(action, IDLE);
  return (
    <form action={formAction} className="space-y-4">
      {children}
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={cn("text-sm", state.status === "error" ? "text-destructive" : "text-success")}
        >
          {tn(state.message)}
        </p>
      )}
      <Button type="submit" variant={destructive ? "destructive" : "outline"} className="h-10" disabled={pending}>
        {pending ? common("processing") : submit}
      </Button>
    </form>
  );
}

function CurrentPassword({ id }: { id: string }) {
  const t = useT("profile");
  return <Field id={id} name="currentPassword" label={t("currentPassword")} type="password" autoComplete="current-password" />;
}

function Field({ id, label, name = id, ...props }: { id: string; label: string } & ComponentProps<"input">) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={name} required className="h-10" {...props} />
    </div>
  );
}
