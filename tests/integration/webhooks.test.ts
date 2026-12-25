import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { getStripe } from "@/lib/stripe";
import { deliver, fakeStripe, newMember, newUser, sql, subscriptionRow } from "./helpers";

const eventRow = async (id: string) => (await sql`SELECT * FROM public.webhook_events WHERE event_id = ${id}`)[0];

describe("webhook endpoint", () => {
  it("rejects a wrong signature and stores nothing", async () => {
    const res = await deliver("customer.subscription.updated", { id: "sub_x" }, { secret: "whsec_wrong" });
    expect(res.status).toBe(400);
    expect(await eventRow(res.id)).toBeUndefined();
  });

  it("creates the subscription and stores only ids", async () => {
    const user = await newUser();
    const customer = await fakeStripe("POST", "/v1/customers");
    const sub = await fakeStripe("POST", "/test/subscriptions", { customer: customer.id, price: "price_demo_monthly" });
    const res = await deliver("checkout.session.completed", {
      mode: "subscription",
      subscription: sub.id,
      client_reference_id: user.id,
      customer_details: { email: "private@example.com" },
    });
    expect(res.outcome).toBe("processed");
    expect(await subscriptionRow(sub.id)).toMatchObject({ userId: user.id, status: "active" });
    expect((await eventRow(res.id))!.payload).toEqual({ subscriptionId: sub.id, userIdHint: user.id });
  });

  it("handles a repeated event once, also when both arrive together", async () => {
    const { stripeId } = await newMember();
    const id = `evt_${randomUUID()}`;
    const results = await Promise.all([1, 2, 3].map(() => deliver("customer.subscription.updated", { id: stripeId }, { id })));
    expect(results.map((r) => r.outcome).sort()).toEqual(["duplicate", "duplicate", "processed"]);
  });

  it("stores the current state, not the one inside a late event", async () => {
    const { stripeId } = await newMember();
    await fakeStripe("DELETE", `/v1/subscriptions/${stripeId}`);
    await deliver("customer.subscription.deleted", { id: stripeId });
    const late = await deliver("customer.subscription.updated", { id: stripeId, status: "active" });
    expect(late.outcome).toBe("processed");
    expect((await subscriptionRow(stripeId))!.status).toBe("canceled");
  });

  it("does not let an older snapshot overwrite a newer one", async () => {
    const { stripeId } = await newMember();
    // The first sync is slow: it holds its answer while the state changes.
    const real = getStripe().subscriptions.retrieve.bind(getStripe().subscriptions);
    const spy = vi.spyOn(getStripe().subscriptions, "retrieve").mockImplementationOnce(async (...args) => {
      const old = await real(...(args as [string]));
      await fakeStripe("POST", `/test/subscriptions/${stripeId}/silent`, { status: "past_due" });
      await new Promise((r) => setTimeout(r, 200));
      return old;
    });
    const first = deliver("customer.subscription.updated", { id: stripeId });
    await new Promise((r) => setTimeout(r, 80));
    await Promise.all([first, deliver("customer.subscription.updated", { id: stripeId })]);
    spy.mockRestore();
    expect((await subscriptionRow(stripeId))!.status).toBe("past_due");
  });

  it("rolls back and answers 500 when Stripe is unreachable, so the retry works", async () => {
    const { stripeId } = await newMember();
    const spy = vi.spyOn(getStripe().subscriptions, "retrieve").mockRejectedValueOnce(new Error("network"));
    const failed = await deliver("customer.subscription.updated", { id: stripeId });
    spy.mockRestore();
    expect(failed.status).toBe(500);
    expect(await eventRow(failed.id)).toBeUndefined();
    expect((await deliver("customer.subscription.updated", { id: stripeId }, { id: failed.id })).outcome).toBe("processed");
  });

  it("keeps a permanent failure visible and lets it be retried", async () => {
    const customer = await fakeStripe("POST", "/v1/customers");
    const sub = await fakeStripe("POST", "/test/subscriptions", { customer: customer.id, price: "price_demo_monthly" });
    const failed = await deliver("customer.subscription.created", { id: sub.id });
    expect(failed).toMatchObject({ status: 200, outcome: "failed" });
    expect((await eventRow(failed.id))!.error).toContain("Cannot resolve user");

    const user = await newUser();
    await sql`UPDATE public.users SET stripe_customer_id = ${customer.id} WHERE id = ${user.id}`;
    expect((await deliver("customer.subscription.created", { id: sub.id }, { id: failed.id })).outcome).toBe("processed");
    expect(await eventRow(failed.id)).toMatchObject({ status: "processed", error: null, attempts: 2 });
  });

  it("records a second live subscription as a problem and keeps the first", async () => {
    const { user, customerId, stripeId } = await newMember();
    const second = await fakeStripe("POST", "/test/subscriptions", {
      customer: customerId, price: "price_demo_monthly", metadata: { user_id: user.id },
    });
    const res = await deliver("customer.subscription.created", { id: second.id });
    expect(res).toMatchObject({ status: 200, outcome: "failed" });
    expect((await eventRow(res.id))!.error).toContain("Duplicate subscription");
    expect(await subscriptionRow(second.id)).toBeUndefined();
    expect((await subscriptionRow(stripeId))!.status).toBe("active");
  });

  it("accepts a new subscription when only our copy of the old one is live", async () => {
    const { user, customerId, stripeId } = await newMember();
    await fakeStripe("POST", `/test/subscriptions/${stripeId}/silent`, { status: "canceled" });
    const second = await fakeStripe("POST", "/test/subscriptions", {
      customer: customerId, price: "price_demo_monthly", metadata: { user_id: user.id },
    });
    expect((await deliver("customer.subscription.created", { id: second.id })).outcome).toBe("processed");
    expect((await subscriptionRow(stripeId))!.status).toBe("canceled");
    expect((await subscriptionRow(second.id))!.status).toBe("active");
  });

  it("starts the grace period once per failed payment and clears it after payment", async () => {
    const { stripeId } = await newMember();
    await fakeStripe("POST", `/test/subscriptions/${stripeId}/silent`, { status: "past_due" });
    await deliver("customer.subscription.updated", { id: stripeId });
    const first = (await subscriptionRow(stripeId))!.pastDueSince;
    expect(first).toBeInstanceOf(Date);
    await fakeStripe("POST", `/test/subscriptions/${stripeId}/silent`, { status: "unpaid" });
    await deliver("customer.subscription.updated", { id: stripeId });
    expect((await subscriptionRow(stripeId))!.pastDueSince).toEqual(first);
    await fakeStripe("POST", `/test/subscriptions/${stripeId}/silent`, { status: "active" });
    await deliver("customer.subscription.updated", { id: stripeId });
    expect(await subscriptionRow(stripeId)).toMatchObject({ status: "active", pastDueSince: null });
  });
});
