import type { Key } from "@/i18n/translate";

// Plans offered on /pricing. Clients only ever send a PlanKey; the Stripe
// price id is resolved here from server env, so nobody can check out an
// arbitrary price from the Stripe account.
export const PLAN_KEYS = ["monthly", "yearly"] as const;
export type PlanKey = (typeof PLAN_KEYS)[number];

export interface PlanDefinition {
  key: PlanKey;
  // Keys of the "plans" messages.
  title: Key<"plans">;
  name: Key<"plans">;
  tagline: Key<"plans">;
  features: Key<"plans">[];
  highlighted: boolean;
}

export const PLANS: Record<PlanKey, PlanDefinition> = {
  monthly: {
    key: "monthly",
    title: "monthly",
    name: "monthlyName",
    tagline: "monthlyTagline",
    features: ["monthly1", "monthly2", "monthly3", "monthly4"],
    highlighted: false,
  },
  yearly: {
    key: "yearly",
    title: "yearly",
    name: "yearlyName",
    tagline: "yearlyTagline",
    features: ["yearly1", "yearly2", "yearly3", "yearly4"],
    highlighted: true,
  },
};

export function isPlanKey(value: unknown): value is PlanKey {
  return typeof value === "string" && (PLAN_KEYS as readonly string[]).includes(value);
}

/** Stripe price id for a plan, or null when it is not configured. */
export function priceIdFor(plan: PlanKey): string | null {
  const id = plan === "monthly" ? process.env.STRIPE_PRICE_MONTHLY : process.env.STRIPE_PRICE_YEARLY;
  return id || null;
}
