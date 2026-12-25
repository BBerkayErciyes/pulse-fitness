import { createHmac, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll } from "vitest";
import { getDb } from "@/db";
import { subscriptions } from "@/db/schema";
import { POST as webhookRoute } from "@/app/api/webhooks/stripe/route";
import { connectLocal, createUser, fakeStripe } from "../../scripts/lib/local.mjs";

export { fakeStripe };
export const sql = connectLocal({ max: 2 });
export const DAY = 86_400_000;
export const unix = (ms: number) => Math.floor(ms / 1000);

const created: string[] = [];
const events: string[] = [];
const startedAt = new Date();
afterAll(async () => {
  if (created.length > 0) {
    await sql`DELETE FROM public.access_logs WHERE user_id = ANY(${created})`;
    await sql`DELETE FROM auth.users WHERE id = ANY(${created})`;
  }
  await sql`DELETE FROM public.webhook_events WHERE event_id = ANY(${events})`;
  // Refused codes without a known member.
  await sql`DELETE FROM public.access_logs WHERE user_id IS NULL AND NOT granted AND created_at >= ${startedAt}`;
  await sql.end();
});

export async function newUser(options: Record<string, unknown> = {}): Promise<{ id: string; email: string }> {
  const email = `test-${randomUUID()}@example.com`;
  const id: string = await createUser(sql, { email, password: "test-password", ...options } as never);
  created.push(id);
  return { id, email };
}

interface FakeSubscription {
  id: string;
  status: string;
  trial_end: number | null;
  cancel_at: number | null;
  metadata: Record<string, string>;
  items: { data: { current_period_end: number }[] };
}
export const stripeSubscription = (id: string): Promise<FakeSubscription> => fakeStripe("GET", `/v1/subscriptions/${id}`);

/** A paying member whose subscription already reached us through a webhook. */
export async function newMember({ plan = "yearly", endsInDays = 100 } = {}) {
  const user = await newUser();
  const customer = await fakeStripe("POST", "/v1/customers", { metadata: { user_id: user.id } });
  await sql`UPDATE public.users SET stripe_customer_id = ${customer.id} WHERE id = ${user.id}`;
  const sub: FakeSubscription = await fakeStripe("POST", "/test/subscriptions", {
    customer: customer.id,
    price: `price_demo_${plan}`,
    metadata: { user_id: user.id },
    period_end: unix(Date.now() + endsInDays * DAY),
  });
  await deliver("customer.subscription.created", { id: sub.id });
  const row = await subscriptionRow(sub.id);
  return { user, customerId: customer.id as string, stripeId: sub.id, subscriptionId: row!.id };
}

export async function subscriptionRow(stripeId: string) {
  const [row] = await getDb().select().from(subscriptions).where(eq(subscriptions.stripeSubscriptionId, stripeId));
  return row;
}

/** Sends a signed event to the real webhook route. */
export async function deliver(type: string, object: object, { id = `evt_${randomUUID()}`, secret = process.env.STRIPE_WEBHOOK_SECRET! } = {}) {
  events.push(id);
  const body = JSON.stringify({ id, object: "event", type, data: { object } });
  const t = unix(Date.now());
  const v1 = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  const res = await webhookRoute(
    new Request("http://localhost/api/webhooks/stripe", { method: "POST", headers: { "stripe-signature": `t=${t},v1=${v1}` }, body }),
  );
  const text = await res.text();
  return { id, status: res.status, outcome: res.ok ? (JSON.parse(text).outcome as string) : null };
}
