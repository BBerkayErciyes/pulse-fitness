import { describe, expect, it, vi } from "vitest";
import { checkAccessEligibility } from "@/lib/access/eligibility";
import { listMembers } from "@/lib/admin/queries";
import { getStripe } from "@/lib/stripe";
import { freezeSubscription, getRemainingFreezeDays, latestFreeze, unfreezeSubscription } from "@/lib/subscriptions/freeze";
import { DAY, deliver, fakeStripe, newMember, sql, stripeSubscription, subscriptionRow, unix } from "./helpers";

const freeze = (subscriptionId: string, days: number) => freezeSubscription({ subscriptionId, days, actorId: null });
const periodEnd = async (stripeId: string) => (await stripeSubscription(stripeId)).items.data[0]!.current_period_end;

/** Pretends the running freeze began `hours` ago, in both systems. */
async function rewind(subscriptionId: string, stripeId: string, hours: number) {
  await sql`UPDATE public.subscription_freezes SET frozen_from = frozen_from - make_interval(hours => ${hours}),
    frozen_until = frozen_until - make_interval(hours => ${hours}) WHERE subscription_id = ${subscriptionId}`;
  const [f] = await sql`SELECT * FROM public.subscription_freezes WHERE subscription_id = ${subscriptionId}`;
  await fakeStripe("POST", `/v1/subscriptions/${stripeId}`, {
    metadata: { freeze_from: unix(f!.frozen_from.getTime()), freeze_until: unix(f!.frozen_until.getTime()) },
  });
}

describe("freeze", () => {
  it("blocks entry and moves the renewal by exactly the frozen days", async () => {
    const m = await newMember();
    const before = await periodEnd(m.stripeId);
    expect(await freeze(m.subscriptionId, 14)).toMatchObject({ ok: true });

    expect(await periodEnd(m.stripeId)).toBe(before + 14 * 86_400);
    expect((await stripeSubscription(m.stripeId)).status).toBe("trialing");
    // Stored as active: the member must not look like someone on a free trial.
    expect(await subscriptionRow(m.stripeId)).toMatchObject({ status: "active", currentPeriodEnd: new Date((before + 14 * 86_400) * 1000) });
    expect(await checkAccessEligibility(m.user.id)).toMatchObject({ eligible: false, reason: "subscription_frozen" });
    expect(await getRemainingFreezeDays(m.user.id)).toBe(16);
  });

  it("shows the member as frozen by the same clock that started the freeze", async () => {
    const m = await newMember();
    // An app server whose clock is an hour ahead of the database.
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 3_600_000 });
    try {
      expect(await freeze(m.subscriptionId, 7)).toMatchObject({ ok: true });
      expect((await listMembers({ id: m.user.id })).rows[0]).toMatchObject({ displayStatus: "frozen" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("lets the member in again by itself when the freeze is over", async () => {
    const m = await newMember();
    await freeze(m.subscriptionId, 7);
    const after = new Date(Date.now() + 7 * DAY + 1000);
    expect(await checkAccessEligibility(m.user.id, undefined, after)).toMatchObject({ eligible: true });
  });

  it("gives back only the days used when it ends early", async () => {
    const m = await newMember();
    const before = await periodEnd(m.stripeId);
    await freeze(m.subscriptionId, 20);
    await rewind(m.subscriptionId, m.stripeId, 5 * 24 + 1);
    expect(await unfreezeSubscription(m.subscriptionId)).toMatchObject({ ok: true });

    const extension = (await periodEnd(m.stripeId)) - before;
    expect(extension).toBeGreaterThanOrEqual(121 * 3600);
    expect(extension).toBeLessThan(121 * 3600 + 30);
    expect(await checkAccessEligibility(m.user.id)).toMatchObject({ eligible: true });
    // Five days and one hour count as six.
    expect(await getRemainingFreezeDays(m.user.id)).toBe(24);
  });

  it("enforces 30 days a year over several freezes", async () => {
    const m = await newMember();
    await freeze(m.subscriptionId, 20);
    await rewind(m.subscriptionId, m.stripeId, 25 * 24);
    expect(await freeze(m.subscriptionId, 11)).toEqual({ ok: false, message: { key: "freezeAtMost", vars: { count: 10 } } });
    expect(await freeze(m.subscriptionId, 10)).toMatchObject({ ok: true });
  });

  it("accepts only one of several simultaneous requests", async () => {
    const m = await newMember();
    const before = await periodEnd(m.stripeId);
    const results = await Promise.all([1, 2, 3].map(() => freeze(m.subscriptionId, 10)));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await periodEnd(m.stripeId)).toBe(before + 10 * 86_400);
  });

  it("checks the live Stripe state, not our copy", async () => {
    const m = await newMember();
    await fakeStripe("POST", `/test/subscriptions/${m.stripeId}/silent`, { status: "past_due" });
    expect(await freeze(m.subscriptionId, 5)).toMatchObject({ ok: false });
    expect((await subscriptionRow(m.stripeId))!.status).toBe("past_due");
  });

  it("refuses a subscription that is set to cancel", async () => {
    const m = await newMember();
    await fakeStripe("POST", `/v1/subscriptions/${m.stripeId}`, { cancel_at_period_end: true });
    expect(await freeze(m.subscriptionId, 5)).toMatchObject({ ok: false });
  });

  it("keeps a cancellation made during the freeze on the period end", async () => {
    const m = await newMember();
    await freeze(m.subscriptionId, 10);
    await fakeStripe("POST", `/v1/subscriptions/${m.stripeId}`, { cancel_at: await periodEnd(m.stripeId) });
    await unfreezeSubscription(m.subscriptionId);
    const sub = await stripeSubscription(m.stripeId);
    expect(sub.cancel_at).toBe(sub.items.data[0]!.current_period_end);
    expect((await subscriptionRow(m.stripeId))!.cancelAtPeriodEnd).toBe(true);
  });

  it("never shortens a renewal date that someone else has moved", async () => {
    const m = await newMember();
    await freeze(m.subscriptionId, 10);
    const moved = (await periodEnd(m.stripeId)) + 60 * 86_400;
    await fakeStripe("POST", `/v1/subscriptions/${m.stripeId}`, { trial_end: moved, proration_behavior: "none" });
    await unfreezeSubscription(m.subscriptionId);
    expect(await periodEnd(m.stripeId)).toBe(moved);
    expect(await checkAccessEligibility(m.user.id)).toMatchObject({ eligible: true });
  });

  it("does not touch a period that was paid while the freeze was being prepared", async () => {
    const m = await newMember();
    const real = getStripe().subscriptions.retrieve.bind(getStripe().subscriptions);
    const spy = vi.spyOn(getStripe().subscriptions, "retrieve").mockImplementationOnce(async (...args) => {
      const before = await real(...(args as [string]));
      await fakeStripe("POST", `/test/subscriptions/${m.stripeId}/advance`);
      return before;
    });
    expect(await freeze(m.subscriptionId, 10)).toMatchObject({ ok: false });
    spy.mockRestore();
    const sub = await stripeSubscription(m.stripeId);
    expect(sub).toMatchObject({ status: "active", trial_end: null });
    expect(await getRemainingFreezeDays(m.user.id)).toBe(30);
  });

  it("gives the quota back when Stripe rejects the freeze", async () => {
    // More than two years ahead: refused by Stripe.
    const m = await newMember({ endsInDays: 800 });
    expect(await freeze(m.subscriptionId, 5)).toMatchObject({ ok: false });
    expect(await getRemainingFreezeDays(m.user.id)).toBe(30);
  });

  it("is completed by the webhook when the answer from Stripe was lost", async () => {
    const m = await newMember();
    const real = getStripe().subscriptions.update.bind(getStripe().subscriptions);
    const spy = vi.spyOn(getStripe().subscriptions, "update").mockImplementationOnce(async (...args) => {
      await real(...(args as Parameters<typeof real>));
      throw new Error("connection reset");
    });
    expect(await freeze(m.subscriptionId, 9)).toMatchObject({ ok: false });
    spy.mockRestore();
    expect(await latestFreeze(m.subscriptionId)).toBeNull();

    await deliver("customer.subscription.updated", { id: m.stripeId });
    expect(await latestFreeze(m.subscriptionId)).toMatchObject({ requestedDays: 9, status: "applied" });
    expect(await checkAccessEligibility(m.user.id)).toMatchObject({ reason: "subscription_frozen" });
  });

  it("renews as usual after the freeze", async () => {
    const m = await newMember();
    await freeze(m.subscriptionId, 7);
    await fakeStripe("POST", `/test/subscriptions/${m.stripeId}/advance`);
    await deliver("customer.subscription.updated", { id: m.stripeId });
    expect((await stripeSubscription(m.stripeId)).status).toBe("active");
    expect((await subscriptionRow(m.stripeId))!.status).toBe("active");
  });
});
