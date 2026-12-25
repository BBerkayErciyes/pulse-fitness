"use client";

import { useNotice, useT } from "@/i18n/provider";
import { MailCheck } from "lucide-react";
import { Link } from "@/i18n/link";
import { useActionState, type ComponentProps } from "react";
import { ConsentCheckboxes } from "@/components/consent-checkboxes";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LEGAL_DOCUMENTS } from "@/lib/legal/documents";
import { NAME_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/profile/validation";
import { signUp, type SignUpState } from "./actions";

const INITIAL: SignUpState = { status: "idle" };

export function SignUpForm() {
  const t = useT("auth");
  const common = useT("common");
  const tn = useNotice();
  const [state, action, pending] = useActionState(signUp, INITIAL);

  if (state.status === "check-email") {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <MailCheck className="size-5 text-success" /> {t("checkEmail")}
          </CardTitle>
          <CardDescription>{state.message && tn(state.message)}</CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/login" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
            {t("backToLogin")}
          </Link>
        </CardContent>
      </Card>
    );
  }

  // React resets the form after every action; keep what was typed on failure.
  const values = state.values ?? { firstName: "", lastName: "", email: "" };
  const error = (field: keyof NonNullable<SignUpState["errors"]>) => {
    const n = state.errors?.[field];
    return n && tn(n);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{t("signup")}</CardTitle>
        <CardDescription>{t("signupHint")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field id="firstName" label={t("firstName")} defaultValue={values.firstName} error={error("firstName")} autoComplete="given-name" maxLength={NAME_MAX_LENGTH} required />
            <Field id="lastName" label={t("lastName")} defaultValue={values.lastName} error={error("lastName")} autoComplete="family-name" maxLength={NAME_MAX_LENGTH} required />
          </div>
          <Field id="email" label={t("email")} type="email" inputMode="email" defaultValue={values.email} error={error("email")} autoComplete="email" required />
          <Field id="password" label={t("password")} type="password" error={error("password")} autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} required hint={t("passwordHint", { min: PASSWORD_MIN_LENGTH })} />

          <ConsentCheckboxes documents={LEGAL_DOCUMENTS} error={error("consents")} disabled={pending} />

          {state.status === "error" && state.message && (
            <p role="alert" className="text-sm text-destructive">
              {tn(state.message)}
            </p>
          )}

          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            {pending ? common("pleaseWait") : t("createAccount")}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          {t("haveAccount")}{" "}
          <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
            {t("login")}
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

function Field({
  id,
  label,
  error,
  hint,
  ...props
}: { id: string; label: string; error?: string; hint?: string } & ComponentProps<"input">) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...props} />
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-xs text-muted-foreground">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
