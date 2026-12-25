import { describe, expect, it } from "vitest";
import { evaluateAccess, graceEndsAt, type AccessSubject } from "@/lib/access/rules";
import { addDays } from "@/lib/subscriptions/freeze-rules";

const now = new Date("2026-06-15T10:00:00Z");
const active: AccessSubject = {
  status: "active",
  currentPeriodEnd: addDays(now, 10),
  cancelAtPeriodEnd: false,
  pastDueSince: null,
  freeze: null,
};
const reason = (sub: AccessSubject | null) => {
  const v = evaluateAccess(sub, now);
  return v.allowed ? "allowed" : v.reason;
};

describe("evaluateAccess", () => {
  it.each<[string, AccessSubject | null, string]>([
    ["no subscription", null, "no_subscription"],
    ["canceled, even inside its period", { ...active, status: "canceled" }, "no_subscription"],
    ["active", active, "allowed"],
    ["paused in Stripe", { ...active, status: "paused" }, "subscription_paused"],
    ["renewal event up to 3 days late", { ...active, currentPeriodEnd: addDays(now, -2.9) }, "allowed"],
    ["renewal event more than 3 days late", { ...active, currentPeriodEnd: addDays(now, -3) }, "subscription_expired"],
    ["set to cancel, period running", { ...active, cancelAtPeriodEnd: true }, "allowed"],
    ["set to cancel, period over: no tolerance", { ...active, cancelAtPeriodEnd: true, currentPeriodEnd: now }, "subscription_expired"],
    ["payment failed today", { ...active, status: "past_due", pastDueSince: now }, "allowed"],
    ["payment failed 6.9 days ago", { ...active, status: "past_due", pastDueSince: addDays(now, -6.9) }, "allowed"],
    ["payment failed 7 days ago", { ...active, status: "past_due", pastDueSince: addDays(now, -7) }, "payment_overdue"],
    ["past due without a start date", { ...active, status: "past_due" }, "payment_overdue"],
    ["frozen", { ...active, freeze: { frozenFrom: addDays(now, -1), frozenUntil: addDays(now, 1) } }, "subscription_frozen"],
    ["freeze just ended", { ...active, freeze: { frozenFrom: addDays(now, -1), frozenUntil: now } }, "allowed"],
  ])("%s", (_, sub, expected) => expect(reason(sub)).toBe(expected));
});

it("gives seven days of grace", () => expect(graceEndsAt(now)).toEqual(new Date("2026-06-22T10:00:00Z")));
