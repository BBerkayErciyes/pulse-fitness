"use client";

import { useT } from "@/i18n/provider";
import { localePath, loginPath } from "@/i18n/config";
import { ArrowRight, Loader2 } from "lucide-react";
import { Link } from "@/i18n/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { PlanKey } from "@/lib/billing/plans";

export function CheckoutButton({
  plan,
  highlighted,
  disabled,
}: {
  plan: PlanKey;
  highlighted: boolean;
  disabled?: boolean;
}) {
  const t = useT("pricing");
  const common = useT("common");
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subscribed, setSubscribed] = useState(false);

  async function startCheckout() {
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ plan, locale: t.locale }),
      });
      if (res.status === 401) {
        router.push(loginPath(t.locale, "/pricing"));
        return;
      }
      const body = await res.json().catch(() => ({}));
      if (body.error === "consents_required") {
        // The distance sales contract must be accepted before paying.
        router.push(localePath(t.locale, `/dashboard/consents?next=${localePath(t.locale, "/pricing")}`));
        return;
      }
      if (!res.ok || typeof body.url !== "string") {
        setSubscribed(body.error === "already_subscribed");
        setError(t.find(body.error) ?? t("checkoutFailed"));
        setPending(false);
        return;
      }
      // Full navigation to Stripe-hosted Checkout; keep the spinner until it loads.
      window.location.assign(body.url);
    } catch {
      setError(common("connectionError"));
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button
        size="lg"
        variant={highlighted ? "default" : "outline"}
        className="h-12 w-full text-base"
        onClick={startCheckout}
        disabled={pending || disabled}
      >
        {pending ? <Loader2 className="animate-spin" /> : null}
        {pending ? common("redirecting") : t("start")}
        {!pending && <ArrowRight />}
      </Button>
      {error && (
        <p role="alert" className="text-center text-sm text-destructive">
          {error}{" "}
          {subscribed && (
            <Link href="/dashboard" className="font-medium underline underline-offset-4">
              {t("goToPanel")}
            </Link>
          )}
        </p>
      )}
    </div>
  );
}
