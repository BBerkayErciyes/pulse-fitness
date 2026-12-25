"use client";

import { useT } from "@/i18n/provider";
import { loginPath } from "@/i18n/config";
import { ExternalLink, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function ManageBillingButton({ emphasized = false }: { emphasized?: boolean }) {
  const t = useT("member");
  const common = useT("common");
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openPortal() {
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: t.locale }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 401) {
        router.push(loginPath(t.locale, "/dashboard"));
        return;
      }
      if (!res.ok || typeof body.url !== "string") {
        setError((body.error in { no_billing_account: 1, billing_not_configured: 1 } ? t.find(body.error) : undefined) ?? t("portalFailed"));
        setPending(false);
        return;
      }
      // Stripe-hosted portal; it sends the member back to /dashboard.
      window.location.assign(body.url);
    } catch {
      setError(common("connectionError"));
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button
        variant={emphasized ? "default" : "outline"}
        size="lg"
        className="h-11 w-full sm:w-auto sm:px-5"
        onClick={openPortal}
        disabled={pending}
      >
        {pending ? <Loader2 className="animate-spin" /> : <ExternalLink />}
        {pending ? common("redirecting") : t("manage")}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
