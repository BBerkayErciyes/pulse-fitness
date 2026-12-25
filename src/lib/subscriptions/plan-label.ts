import type { Locale } from "@/i18n/config";
import { formatMoney } from "@/i18n/format";
import { translator } from "@/i18n/translator";
import { PLAN_KEYS, PLANS, priceIdFor } from "@/lib/billing/plans";
import type { PlanInfo } from "./dashboard";

/** Our own plans have a name in each language; for any other price it is the product name in Stripe. */
export function planName(locale: Locale, priceId: string, plan: Pick<PlanInfo, "name">): string {
  const key = PLAN_KEYS.find((k) => priceIdFor(k) === priceId);
  return key ? translator(locale, "plans")(PLANS[key].name) : plan.name;
}

/** Name and price, e.g. "Pulse Monthly" and "₺499.00 / month". */
export function planLabel(locale: Locale, priceId: string, plan: PlanInfo): { name: string; price: string | null } {
  const name = planName(locale, priceId, plan);
  if (plan.unitAmount === null || !plan.currency) return { name, price: null };
  const interval = translator(locale, "plans").find(plan.interval);
  const amount = formatMoney(locale, plan.unitAmount, plan.currency);
  return { name, price: interval ? `${amount} / ${interval}` : amount };
}
