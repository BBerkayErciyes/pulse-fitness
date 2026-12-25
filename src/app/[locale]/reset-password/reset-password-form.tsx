"use client";

import { useT } from "@/i18n/provider";
import { localePath } from "@/i18n/config";
import { Link } from "@/i18n/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useHydrated } from "@/lib/use-hydrated";

const MIN_LENGTH = 8;

export function ResetPasswordForm() {
  const t = useT("auth");
  const common = useT("common");
  const router = useRouter();
  const hydrated = useHydrated();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionMissing, setSessionMissing] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    const confirm = String(form.get("confirm"));

    if (password !== confirm) {
      setError(t("passwordMismatch"));
      return;
    }

    setPending(true);
    setError(null);
    // Works only with the recovery session created by /auth/confirm.
    const { error } = await createSupabaseBrowserClient().auth.updateUser({ password });
    if (error) {
      setPending(false);
      if (error.name === "AuthSessionMissingError" || error.status === 401) {
        setSessionMissing(true);
      } else if (error.code === "same_password") {
        setError(t("samePassword"));
      } else if (error.code === "weak_password") {
        setError(t("weakPassword"));
      } else {
        setError(t("passwordNotUpdated"));
      }
      return;
    }

    router.replace(localePath(t.locale, "/dashboard"));
    router.refresh();
  }

  if (sessionMissing) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{t("linkExpired")}</CardTitle>
          <CardDescription>
            {t("resetLinkInvalid")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/forgot-password" className="font-medium text-primary underline-offset-4 hover:underline">
            {t("sendNewLink")}
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{t("setNewPassword")}</CardTitle>
        <CardDescription>{t("passwordHint", { min: MIN_LENGTH })}</CardDescription>
      </CardHeader>
      <CardContent>
        <form method="post" onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="password">{t("newPassword")}</Label>
            <Input id="password" name="password" type="password" autoComplete="new-password" minLength={MIN_LENGTH} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm">{t("repeatPassword")}</Label>
            <Input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={MIN_LENGTH} required />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" className="h-11 w-full" disabled={pending || !hydrated}>
            {pending ? common("saving") : t("updatePassword")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
