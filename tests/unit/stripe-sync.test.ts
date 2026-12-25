import type Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { endsWithPeriod, mapStripeStatus, PermanentSyncError } from "@/lib/subscriptions/stripe-sync";

const sub = (fields: Partial<Stripe.Subscription>) =>
  ({ id: "sub_1", status: "active", pause_collection: null, cancel_at: null, cancel_at_period_end: false, ...fields }) as Stripe.Subscription;

describe("mapStripeStatus", () => {
  it.each([
    ["active", "active"],
    ["trialing", "active"], // a freeze moved the renewal date; not a free trial
    ["past_due", "past_due"],
    ["unpaid", "past_due"],
    ["paused", "paused"],
    ["canceled", "canceled"],
    ["incomplete_expired", "canceled"],
  ] as const)("%s -> %s", (status, expected) => expect(mapStripeStatus(sub({ status }))).toBe(expected));

  it("treats paused collection as paused", () => {
    expect(mapStripeStatus(sub({ pause_collection: { behavior: "void", resumes_at: null } }))).toBe("paused");
  });
  it("stores nothing while the first payment is pending", () => {
    expect(mapStripeStatus(sub({ status: "incomplete" }))).toBeNull();
  });
  it("refuses a status it does not know", () => {
    expect(() => mapStripeStatus(sub({ status: "new_status" as never }))).toThrow(PermanentSyncError);
  });
});

describe("endsWithPeriod", () => {
  it.each([
    ["renews", {}, false],
    ["flag set", { cancel_at_period_end: true }, true],
    ["date at the period end", { cancel_at: 1000 }, true],
    ["date before the period end", { cancel_at: 900 }, true],
    ["date in a later period", { cancel_at: 2000 }, false],
  ])("%s", (_, fields, expected) => expect(endsWithPeriod(sub(fields), 1000)).toBe(expected));
});
