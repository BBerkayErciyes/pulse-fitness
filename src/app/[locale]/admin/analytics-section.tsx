import { planName } from "@/lib/subscriptions/plan-label";
import type { T } from "@/i18n/translate";
import { getT } from "@/i18n/server";
import { formatDay, formatMoney, formatNumber } from "@/i18n/format";
import { CalendarRange, TrendingUp, UserCheck, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStaff } from "@/lib/admin/auth";
import { ACCESS_CHART_DAYS, getDailyAccess, getFinance, type Finance } from "@/lib/admin/analytics";
import { AccessChart } from "./access-chart";

export async function AnalyticsSection() {
  const viewer = await requireStaff();
  const t = await getT("admin");
  // Finance is fetched only for admins; for staff the RPC would refuse anyway.
  const [days, finance] = await Promise.all([getDailyAccess(), viewer.role === "admin" ? getFinance() : null]);

  const totalEntries = days.reduce((sum, d) => sum + d.granted, 0);
  const busiest = days.reduce<(typeof days)[number] | null>((top, d) => (d.granted > (top?.granted ?? 0) ? d : top), null);
  const busiestLabel = busiest && formatDay(t.locale, busiest.day, { weekday: "long" });

  return (
    <section aria-labelledby="analytics-heading" className="space-y-4">
      <h2 id="analytics-heading" className="text-lg font-semibold tracking-tight">
        {t("analytics")}
      </h2>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {finance && <FinanceKpis finance={finance} t={t} />}
        <Kpi
          label={t("lastDays", { days: ACCESS_CHART_DAYS })}
          value={formatNumber(t.locale, totalEntries)}
          icon={CalendarRange}
          hint={t("dailyAverage", { average: formatNumber(t.locale, totalEntries / days.length, { maximumFractionDigits: 1 }) })}
        />
        <Kpi
          label={t("busiestDay")}
          value={busiest ? t("entriesCount", { count: busiest.granted }) : "—"}
          icon={Users}
          hint={busiestLabel ?? t("noEntriesThisWeek")}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className={finance ? "lg:col-span-2" : "lg:col-span-3"}>
          <CardHeader>
            <CardTitle>{t("dailyEntries")}</CardTitle>
            <CardDescription>{t("dailyEntriesHint", { days: ACCESS_CHART_DAYS })}</CardDescription>
          </CardHeader>
          <CardContent>
            <AccessChart days={days} />
          </CardContent>
        </Card>
        {finance && <PlanBreakdown revenue={finance.revenue} t={t} />}
      </div>
    </section>
  );
}

function FinanceKpis({ finance, t }: { finance: Finance; t: T<"admin"> }) {
  const { liveSubscribers, pastDue, ending, mrr, unpricedPlans } = finance;
  const subscriberHint = [pastDue > 0 && t("overdueCount", { count: pastDue }), ending > 0 && t("endingCount", { count: ending })]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      <Kpi
        label={t("activeSubscribers")}
        value={formatNumber(t.locale, liveSubscribers)}
        icon={UserCheck}
        hint={subscriberHint || t("subscribersHint")}
      />
      <Kpi
        label={t("monthlyRevenue")}
        value={mrr.length ? mrr.map((m) => formatMoney(t.locale, m.amount, m.currency)).join(" + ") : "—"}
        icon={TrendingUp}
        hint={
          unpricedPlans > 0 ? t("unpriced", { count: unpricedPlans }) : t("yearlySplit")
        }
      />
    </>
  );
}

function PlanBreakdown({ revenue, t }: { revenue: Finance["revenue"]; t: T<"admin"> }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("planBreakdown")}</CardTitle>
        <CardDescription>{t("planBreakdownHint")}</CardDescription>
      </CardHeader>
      <CardContent>
        {revenue.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noSubscriptions")}</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {revenue.map((p) => (
              <li key={p.planId} className="flex items-baseline justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <span>
                  <span className="block font-medium">{planName(t.locale, p.planId, p)}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{t("subscribers", { count: p.live })}</span>
                </span>
                <span className="text-right tabular-nums">
                  {p.monthlyAmount !== null && p.currency ? (
                    <>
                      {formatMoney(t.locale, Math.round(p.live * p.monthlyAmount), p.currency)}
                      <span className="block text-xs text-muted-foreground">{t("perMonth")}</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">{t("noPrice")}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function Kpi({ label, value, icon: Icon, hint }: { label: string; value: string; icon: LucideIcon; hint: string }) {
  return (
    <Card size="sm" className="gap-2 px-4">
      <div className="flex items-center justify-between text-muted-foreground">
        <span className="text-xs font-medium">{label}</span>
        <Icon className="size-4" />
      </div>
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </Card>
  );
}
