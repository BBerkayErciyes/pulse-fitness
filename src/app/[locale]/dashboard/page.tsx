import { privatePage } from "@/lib/site";
import { getT, redirectTo, redirectToLogin } from "@/i18n/server";
import { TIME_ZONE } from "@/i18n/format";
import { ClientMessages } from "@/i18n/client-messages";
import { Preferences } from "@/components/preferences";
import { ArrowRight, Info, LogOut, PartyPopper, Settings, ShieldCheck, UserRound } from "lucide-react";
import type { Metadata } from "next";
import { Link } from "@/i18n/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { evaluateAccess } from "@/lib/access/rules";
import { getMemberDashboard, getPlanInfo } from "@/lib/subscriptions/dashboard";
import { getMissingConsents } from "@/lib/legal/consents";
import { getRemainingFreezeDays, planAllowsSelfFreeze } from "@/lib/subscriptions/freeze";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { AccessQr } from "./access-qr";
import { signOut } from "./actions";
import { AwaitingActivation } from "./checkout-notice";
import { RecentVisits } from "./recent-visits";
import { SubscriptionCard } from "./subscription-card";

export const generateMetadata = async (): Promise<Metadata> => privatePage((await getT("member"))("title"));

// The header is static and prerenders into the shell; everything that reads the
// session streams in behind <Suspense> (required with cacheComponents).
export default async function DashboardPage({ searchParams }: PageProps<"/[locale]/dashboard">) {
  const [t, common] = await Promise.all([getT("member"), getT("common")]);
  return (
    <div className="flex flex-1 flex-col bg-muted/40">
      <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <BrandLogo header />
          <div className="flex items-center gap-1">
            <Preferences />
            <Link
              href="/dashboard/profile"
              className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-muted-foreground")}
            >
              <UserRound /> <span className="sr-only sm:not-sr-only">{t("profile")}</span>
            </Link>
            <form action={signOut}>
              <Button type="submit" variant="ghost" size="sm" className="text-muted-foreground">
                <LogOut /> <span className="sr-only sm:not-sr-only">{common("signOut")}</span>
              </Button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6 md:py-10">
        <ClientMessages namespaces={["member", "notices", "accessReasons"]}>
          <Suspense fallback={<DashboardSkeleton label={common("loading")} />}>
            <MemberDashboard searchParams={searchParams} />
          </Suspense>
        </ClientMessages>
      </main>
    </div>
  );
}

function greeting(now: Date) {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: TIME_ZONE }).format(now),
  );
  if (hour < 12) return "morning" as const;
  if (hour < 18) return "afternoon" as const;
  return "evening" as const;
}

const requestTime = () => new Date();

// Not cached on purpose: subscription status must reflect the latest webhook.
async function MemberDashboard({ searchParams }: Pick<PageProps<"/[locale]/dashboard">, "searchParams">) {
  // Per-request by nature; also keeps getClaims()' expiry check and the
  // greeting clock (Date.now) out of prerendering.
  await connection();
  const [t, reasons] = await Promise.all([getT("member"), getT("accessReasons")]);
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return redirectToLogin("/dashboard");

  const [{ profile, subscription, recentVisits }, { success, canceled }, missingConsents] = await Promise.all([
    getMemberDashboard(userId),
    searchParams,
    getMissingConsents(userId),
  ]);
  // Accounts without the current legal consents (created before Phase 12, or
  // outside /signup) accept them before using the panel.
  if (missingConsents.length > 0) return redirectTo("/dashboard/consents");
  const plan = subscription ? await getPlanInfo(subscription.planId) : null;
  const now = requestTime();
  const access = evaluateAccess(subscription, now);
  const canEnter = access.allowed;
  const freezeDaysLeft = subscription ? await getRemainingFreezeDays(userId, now) : 0;

  return (
    <>
      {success === "true" &&
        (canEnter ? (
          <div role="status" className="flex items-start gap-3 rounded-xl bg-success/15 p-4 text-sm">
            <PartyPopper className="mt-0.5 size-4 shrink-0 text-success" />
            <p>
              <span className="font-medium">{t("welcome")}</span> {t("welcomeText")}
            </p>
          </div>
        ) : (
          <AwaitingActivation />
        ))}
      {canceled === "true" && !canEnter && (
        <div role="status" className="flex items-start gap-3 rounded-xl bg-muted p-4 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <p>
            {t("paymentNotCompleted")}{" "}
            <Link href="/pricing" className="font-medium text-primary underline-offset-4 hover:underline">
              {t("seePlansAgain")}
            </Link>
          </p>
        </div>
      )}

      <section className="flex items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{t(greeting(now))},</p>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
            {profile?.firstName || t("fallbackName")} 👋
          </h1>
        </div>
        {(profile?.role === "admin" || profile?.role === "staff") && (
          <Link href="/admin" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Settings /> {profile.role === "admin" ? t("adminPanel") : t("staffPanel")}
          </Link>
        )}
      </section>

      <div className="grid gap-6 md:grid-cols-5">
        <Card className="md:col-span-2 md:row-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-primary" /> {t("entryTitle")}
            </CardTitle>
            <CardDescription>{t("entryHint")}</CardDescription>
          </CardHeader>
          <CardContent>
            {access.allowed ? (
              <AccessQr />
            ) : (
              <div className="space-y-4">
                <p className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">
                  {reasons.find(access.reason)}{" "}
                  {access.reason === "subscription_frozen"
                    ? t("afterFreeze")
                    : t("needMembership")}
                </p>
                {/* No-subscription users get the CTA in the subscription card instead. */}
                {subscription?.status === "canceled" && (
                  <Link href="/pricing" className={cn(buttonVariants({ size: "lg" }), "h-12 w-full text-base")}>
                    {t("seePlans")} <ArrowRight />
                  </Link>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="md:col-span-3">
          <SubscriptionCard
            subscription={subscription}
            plan={plan}
            now={now.getTime()}
            canSelfFreeze={plan !== null && planAllowsSelfFreeze(plan)}
            freezeDaysLeft={freezeDaysLeft}
          />
        </div>
        <div className="md:col-span-3">
          <RecentVisits visits={recentVisits} />
        </div>
      </div>
    </>
  );
}

function DashboardSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label={label}>
      <div className="space-y-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-40" />
      </div>
      <div className="grid gap-6 md:grid-cols-5">
        <Skeleton className="h-80 rounded-xl md:col-span-2 md:row-span-2" />
        <Skeleton className="h-56 rounded-xl md:col-span-3" />
        <Skeleton className="h-40 rounded-xl md:col-span-3" />
      </div>
    </div>
  );
}
