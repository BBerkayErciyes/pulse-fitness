"use client";

import { useActionState, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PASSWORD_MIN_LENGTH } from "@/lib/profile/validation";
import { cn } from "@/lib/utils";
import { changeEmail, changePassword, deleteMyAccount, type SecurityFormState } from "./actions";

const IDLE: SecurityFormState = { status: "idle" };

export function EmailForm() {
  return (
    <SecurityForm action={changeEmail} submit="E-postayı değiştir">
      <Field id="newEmail" label="Yeni e-posta" type="email" autoComplete="email" />
      <CurrentPassword id="emailCurrentPassword" />
    </SecurityForm>
  );
}

export function PasswordForm() {
  return (
    <SecurityForm action={changePassword} submit="Şifreyi değiştir">
      <CurrentPassword id="passwordCurrentPassword" />
      <Field id="newPassword" label="Yeni şifre" type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} />
      <Field id="confirmPassword" label="Yeni şifre (tekrar)" type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} />
    </SecurityForm>
  );
}

export function DeleteAccountForm() {
  return (
    <SecurityForm action={deleteMyAccount} submit="Hesabımı kalıcı olarak sil" destructive>
      <CurrentPassword id="deleteCurrentPassword" />
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="confirm" required className="mt-0.5 size-4 accent-destructive" />
        Aboneliğimin hemen iptal edileceğini, kalan süre için iade yapılmayacağını ve bu işlemin geri alınamayacağını
        anladım.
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
  const [state, formAction, pending] = useActionState(action, IDLE);
  return (
    <form action={formAction} className="space-y-4">
      {children}
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={cn("text-sm", state.status === "error" ? "text-destructive" : "text-success")}
        >
          {state.message}
        </p>
      )}
      <Button type="submit" variant={destructive ? "destructive" : "outline"} className="h-10" disabled={pending}>
        {pending ? "İşleniyor…" : submit}
      </Button>
    </form>
  );
}

const CurrentPassword = ({ id }: { id: string }) => (
  <Field id={id} name="currentPassword" label="Mevcut şifre" type="password" autoComplete="current-password" />
);

function Field({ id, label, name = id, ...props }: { id: string; label: string } & ComponentProps<"input">) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={name} required className="h-10" {...props} />
    </div>
  );
}
