import { describe, expect, it, vi } from "vitest";
import { deleteAccount } from "@/lib/account/delete-account";
import { startCheckout } from "@/lib/billing/checkout";
import { hitRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { getStripe } from "@/lib/stripe";
import { applySubscriptionChange } from "@/lib/subscriptions/stripe-actions";
import { fakeStripe, newMember, newUser, sql, stripeSubscription, subscriptionRow } from "./helpers";

const start = (user: { id: string; email: string }) => startCheckout({ user, priceId: "price_demo_monthly", appUrl: "http://localhost:3000", locale: "en" });
const customerOf = async (id: string) => (await sql`SELECT stripe_customer_id AS c FROM public.users WHERE id = ${id}`)[0]!.c as string;
const openSessions = async (customer: string) => (await fakeStripe("GET", `/v1/checkout/sessions?customer=${customer}&status=open`)).data;

describe("checkout", () => {
  it("leaves one payable session and one customer after parallel starts", async () => {
    const user = await newUser();
    const results = await Promise.all([start(user), start(user), start(user)]);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(await openSessions(await customerOf(user.id))).toHaveLength(1);
  });

  it("makes the first tab unusable, so a member cannot pay twice", async () => {
    const user = await newUser();
    const first = await start(user);
    const second = await start(user);
    const pay = (r: typeof first) =>
      fetch(r.ok ? r.url : "", { method: "POST", body: new URLSearchParams({ action: "pay" }), redirect: "manual" });
    expect(await (await pay(first)).text()).toContain("no longer valid");
    expect((await pay(second)).status).toBe(303);
    const subs = await fakeStripe("GET", `/v1/subscriptions?customer=${await customerOf(user.id)}&status=all`);
    expect(subs.data).toHaveLength(1);
  });

  it("finds a payment whose webhook never came, and repairs our copy", async () => {
    const user = await newUser();
    await start(user);
    const sub = await fakeStripe("POST", "/test/subscriptions", {
      customer: await customerOf(user.id), price: "price_demo_monthly", metadata: { user_id: user.id },
    });
    expect(await start(user)).toEqual({ ok: false, error: "already_subscribed" });
    expect(await subscriptionRow(sub.id)).toMatchObject({ userId: user.id, status: "active" });
  });

  it("refuses a member who already has a membership", async () => {
    const { user } = await newMember();
    expect(await start(user)).toEqual({ ok: false, error: "already_subscribed" });
  });
});

describe("admin and member changes", () => {
  it("stores what Stripe returns without waiting for the webhook", async () => {
    const m = await newMember();
    expect(await applySubscriptionChange((s) => s.subscriptions.update(m.stripeId, { cancel_at_period_end: true }), m.stripeId)).toBeNull();
    expect((await subscriptionRow(m.stripeId))!.cancelAtPeriodEnd).toBe(true);
  });
  it("reports a refusal by Stripe and changes nothing", async () => {
    const m = await newMember();
    const res = await applySubscriptionChange((s) => s.subscriptions.cancel("sub_missing"), m.stripeId);
    expect(res).toMatchObject({ ok: false });
    expect((await subscriptionRow(m.stripeId))!.status).toBe("active");
  });
});

describe("account deletion", () => {
  it("cancels billing, removes personal data and keeps anonymous logs", async () => {
    const m = await newMember();
    const [log] = await sql`INSERT INTO public.access_logs (user_id, granted, note) VALUES (${m.user.id}, true, 'sore knee') RETURNING id`;
    expect(await deleteAccount(m.user.id)).toEqual({ ok: true });
    expect((await stripeSubscription(m.stripeId)).status).toBe("canceled");
    const [left] = await sql`SELECT
      (SELECT count(*)::int FROM auth.users WHERE id = ${m.user.id}) AS auth,
      (SELECT count(*)::int FROM public.users WHERE id = ${m.user.id}) AS profile,
      (SELECT count(*)::int FROM public.user_consents WHERE user_id = ${m.user.id}) AS consents,
      (SELECT count(*)::int FROM public.subscriptions WHERE user_id = ${m.user.id}) AS subscriptions`;
    expect(left).toEqual({ auth: 0, profile: 0, consents: 0, subscriptions: 0 });
    expect((await sql`SELECT user_id, note FROM public.access_logs WHERE id = ${log!.id}`)[0]).toEqual({ user_id: null, note: null });
    await sql`DELETE FROM public.access_logs WHERE id = ${log!.id}`;
  });

  it("also cancels a subscription that belongs to another Stripe customer", async () => {
    const m = await newMember();
    const other = await fakeStripe("POST", "/v1/customers");
    await sql`UPDATE public.users SET stripe_customer_id = ${other.id} WHERE id = ${m.user.id}`;
    expect(await deleteAccount(m.user.id)).toEqual({ ok: true });
    expect((await stripeSubscription(m.stripeId)).status).toBe("canceled");
  });

  it("deletes nothing when Stripe does not confirm the cancellation", async () => {
    const m = await newMember();
    const spy = vi.spyOn(getStripe().subscriptions, "cancel").mockRejectedValueOnce(new Error("network"));
    expect(await deleteAccount(m.user.id)).toEqual({ ok: false, reason: "billing_failed" });
    spy.mockRestore();
    expect(await subscriptionRow(m.stripeId)).toBeDefined();
  });

  it("does not delete staff or admins", async () => {
    const admin = await newUser({ role: "admin" });
    expect(await deleteAccount(admin.id)).toEqual({ ok: false, reason: "staff_account" });
  });
});

it("rate limit blocks after the limit, per subject", async () => {
  const { limit } = RATE_LIMITS.qrGenerate;
  const a = crypto.randomUUID();
  const hits = await Promise.all(Array.from({ length: limit + 3 }, () => hitRateLimit("qrGenerate", a)));
  expect(hits.filter(Boolean)).toHaveLength(limit);
  expect(await hitRateLimit("qrGenerate", crypto.randomUUID())).toBe(true);
  await sql`UPDATE public.rate_limits SET window_start = now() - interval '2 minutes' WHERE key = ${`qrGenerate:${a}`}`;
  expect(await hitRateLimit("qrGenerate", a)).toBe(true);
});
