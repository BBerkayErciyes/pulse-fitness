import { getT } from "@/i18n/server";
import { formatMoney } from "@/i18n/format";
import { ClientMessages } from "@/i18n/client-messages";
import { Check, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PLAN_KEYS, PLANS, priceIdFor, type PlanDefinition } from "@/lib/billing/plans";
import { getCachedPlanInfo } from "@/lib/billing/prices";
import { alternates, SITE, socialMetadata } from "@/lib/site";
import { cn } from "@/lib/utils";
import { CheckoutButton } from "./checkout-button";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("pricing");
  return {
    title: t("title"),
    description: t("description"),
    alternates: alternates(t.locale, "/pricing"),
    ...socialMetadata(t.locale, "/pricing", `${t("title")} · ${SITE.name}`, t("description")),
  };
}

export default async function PricingPage() {
  const t = await getT("pricing");
  return (
    <div className="flex flex-1 flex-col bg-gradient-to-b from-primary/10 via-background to-background">
      <SiteHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 md:py-16">
        <section className="mx-auto max-w-xl text-center">
          <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">{t("heading")}</h1>
          <p className="mt-3 text-muted-foreground">
            {t("intro")}
          </p>
        </section>

        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <ClientMessages namespaces={["pricing"]}>
            {PLAN_KEYS.map((key) => (
              <PlanCard key={key} plan={PLANS[key]} />
            ))}
          </ClientMessages>
        </div>

        <p className="mt-10 text-center text-sm text-muted-foreground">
          <ShieldCheck className="mr-1.5 inline size-4 align-[-3px]" />
          {t("secure")}
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}

async function PlanCard({ plan }: { plan: PlanDefinition }) {
  const [t, plans] = await Promise.all([getT("pricing"), getT("plans")]);
  return (
    <Card
      className={cn(
        "relative",
        plan.highlighted && "ring-2 ring-primary shadow-lg shadow-primary/10 md:-translate-y-2",
      )}
    >
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-xl">{plans(plan.title)}</CardTitle>
          {plan.highlighted && <Badge>{t("popular")}</Badge>}
        </div>
        <CardDescription>{plans(plan.tagline)}</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 space-y-6">
        {/* Prices come from Stripe (cached); the rest of the card is static. */}
        <Suspense fallback={<Skeleton className="h-14 w-40" />}>
          <PlanPrice plan={plan} />
        </Suspense>
        <ul className="space-y-2.5 text-sm">
          {plan.features.map((feature) => (
            <li key={feature} className="flex items-start gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-primary" />
              {plans(feature)}
            </li>
          ))}
        </ul>
      </CardContent>
      <CardFooter className="pb-4">
        <div className="w-full">
          <Suspense fallback={<Skeleton className="h-12 w-full rounded-lg" />}>
            <PlanAction plan={plan} />
          </Suspense>
        </div>
      </CardFooter>
    </Card>
  );
}

async function PlanPrice({ plan }: { plan: PlanDefinition }) {
  const [t, plans] = await Promise.all([getT("pricing"), getT("plans")]);
  const priceId = priceIdFor(plan.key);
  const info = priceId ? await getCachedPlanInfo(priceId) : null;

  if (!info?.found || info.unitAmount === null || !info.currency) {
    return <p className="text-2xl font-semibold text-muted-foreground">{t("soon")}</p>;
  }

  const perLabel = plans.find(info.interval) ?? info.interval;
  let detail: string | null = null;
  let savings: number | null = null;

  if (info.interval === "year") {
    detail = t("perMonthOnly", { price: formatMoney(t.locale, Math.round(info.unitAmount / 12), info.currency) });
    const monthlyId = priceIdFor("monthly");
    const monthly = monthlyId ? await getCachedPlanInfo(monthlyId) : null;
    if (monthly?.unitAmount && monthly.currency === info.currency && monthly.interval === "month") {
      const pct = Math.round((1 - info.unitAmount / (monthly.unitAmount * 12)) * 100);
      if (pct > 0) savings = pct;
    }
  }

  return (
    <div>
      <p className="flex items-baseline gap-1">
        <span className="text-4xl font-semibold tracking-tight">{formatMoney(t.locale, info.unitAmount, info.currency)}</span>
        {perLabel && <span className="text-muted-foreground">/ {perLabel}</span>}
      </p>
      {(detail || savings) && (
        <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {detail}
          {savings && <Badge className="bg-success/15 text-success">{t("savings", { percent: savings })}</Badge>}
        </p>
      )}
    </div>
  );
}

async function PlanAction({ plan }: { plan: PlanDefinition }) {
  const priceId = priceIdFor(plan.key);
  const info = priceId ? await getCachedPlanInfo(priceId) : null;
  return <CheckoutButton plan={plan.key} highlighted={plan.highlighted} disabled={!info?.found} />;
}
