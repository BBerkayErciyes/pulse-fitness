"use client";

import { localePath } from "@/i18n/config";
import { useT } from "@/i18n/provider";
import { ArrowLeft, MailCheck } from "lucide-react";
import { Link } from "@/i18n/link";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useHydrated } from "@/lib/use-hydrated";

export function ForgotPasswordForm({ linkInvalid = false }: { linkInvalid?: boolean }) {
  const t = useT("auth");
  const hydrated = useHydrated();
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(
    linkInvalid ? t("resetLinkInvalid") : null,
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setPending(true);
    setError(null);

    // The email link lands on /auth/confirm, which establishes a recovery
    // session and forwards to /reset-password. This URL must be listed under
    // Supabase → Authentication → URL Configuration → Redirect URLs.
    const redirectTo = `${window.location.origin}/auth/confirm?next=${localePath(t.locale, "/reset-password")}`;
    const { error } = await createSupabaseBrowserClient().auth.resetPasswordForEmail(email, { redirectTo });
    setPending(false);

    // Rate limiting is the only error worth surfacing. Anything else (including
    // an unknown address) shows the same confirmation, so the form can't be
    // used to discover which emails have accounts.
    if (error?.status === 429) {
      setError(t("tooManyAttempts"));
      return;
    }
    setSentTo(email);
  }

  if (sentTo) {
    return (
      <Card>
        <CardHeader className="items-center text-center">
          <div className="mx-auto grid size-12 place-items-center rounded-full bg-success/15">
            <MailCheck className="size-6 text-success" />
          </div>
          <CardTitle className="text-xl">{t("checkEmail")}</CardTitle>
          <CardDescription>
            {t.rich("resetSent", { email: <span className="font-medium text-foreground">{sentTo}</span> })}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-center text-sm">
          <p className="text-muted-foreground">{t("checkSpam")}</p>
          <button
            type="button"
            className="font-medium text-primary underline-offset-4 hover:underline"
            onClick={() => setSentTo(null)}
          >
            {t("tryOtherAddress")}
          </button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{t("resetPassword")}</CardTitle>
        <CardDescription>{t("resetHint")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form method="post" onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">{t("email")}</Label>
            <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" className="h-11 w-full" disabled={pending || !hydrated}>
            {pending ? t("sending") : t("sendResetLink")}
          </Button>
        </form>
        <Link
          href="/login"
          className="mt-6 flex items-center justify-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> {t("backToLogin")}
        </Link>
      </CardContent>
    </Card>
  );
}
