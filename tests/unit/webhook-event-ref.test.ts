import type Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { eventRef } from "@/lib/webhooks/process-stripe-event";

const event = (type: string, object: object) => ({ id: "evt_1", type, data: { object } }) as unknown as Stripe.Event;

describe("eventRef", () => {
  it("takes the ids from a paid checkout, and nothing personal", () => {
    const ref = eventRef(
      event("checkout.session.completed", {
        mode: "subscription",
        subscription: "sub_1",
        client_reference_id: "user_1",
        customer_details: { email: "a@example.com" },
      }),
    );
    expect(ref).toEqual({ subscriptionId: "sub_1", userIdHint: "user_1" });
  });
  it.each(["created", "updated", "deleted", "paused", "resumed"])("handles customer.subscription.%s", (t) => {
    expect(eventRef(event(`customer.subscription.${t}`, { id: "sub_2" }))).toEqual({ subscriptionId: "sub_2" });
  });
  it("ignores one-off payments and unrelated events", () => {
    expect(eventRef(event("checkout.session.completed", { mode: "payment", subscription: null }))).toBeNull();
    expect(eventRef(event("customer.subscription.trial_will_end", { id: "sub_3" }))).toBeNull();
    expect(eventRef(event("invoice.paid", { id: "in_1" }))).toBeNull();
  });
});
