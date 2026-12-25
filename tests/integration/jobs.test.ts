import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { POST as maintenanceRoute } from "@/app/api/cron/maintenance/route";
import { sendEmail } from "@/lib/email/resend";
import { runMaintenance } from "@/lib/maintenance";
import { runReminders } from "@/lib/reminders/run";
import { latestFreeze } from "@/lib/subscriptions/freeze";
import { fakeStripe, newMember, newUser, sql, subscriptionRow } from "./helpers";

vi.mock("@/lib/email/resend", () => ({ sendEmail: vi.fn(async () => ({ ok: true, id: "email_1" })), isEmailConfigured: () => true }));

describe("maintenance", () => {
  it("needs the cron secret", async () => {
    const call = (auth: string) => maintenanceRoute(new Request("http://localhost", { method: "POST", headers: { authorization: auth } }));
    expect((await call("Bearer wrong")).status).toBe(401);
  });

  it("repairs a subscription whose cancellation webhook was lost", async () => {
    const m = await newMember();
    await fakeStripe("POST", `/test/subscriptions/${m.stripeId}/silent`, { status: "canceled" });
    await sql`UPDATE public.subscriptions SET current_period_end = now() - interval '2 hours', updated_at = 'epoch',
      current_period_start = now() - interval '1 month' WHERE id = ${m.subscriptionId}`;
    await runMaintenance();
    expect((await subscriptionRow(m.stripeId))!.status).toBe("canceled");
  });

  it("drops an abandoned freeze that never reached Stripe", async () => {
    const m = await newMember();
    await sql`INSERT INTO public.subscription_freezes (subscription_id, user_id, requested_days, frozen_from, frozen_until, base_period_end, created_at)
      VALUES (${m.subscriptionId}, ${m.user.id}, 5, now(), now() + interval '5 days', now() + interval '100 days', now() - interval '1 hour')`;
    await runMaintenance();
    expect(await sql`SELECT 1 FROM public.subscription_freezes WHERE subscription_id = ${m.subscriptionId}`).toHaveLength(0);
    expect(await latestFreeze(m.subscriptionId)).toBeNull();
  });

  it("deletes records past their retention period and nothing newer", async () => {
    const user = await newUser();
    const evt = (days: number, status: string) =>
      sql`INSERT INTO public.webhook_events (event_id, type, status, created_at) VALUES (${`evt_${randomUUID()}`}, 'x', ${status}, now() - make_interval(days => ${days})) RETURNING event_id`;
    const events = (await Promise.all([evt(91, "processed"), evt(89, "processed"), evt(364, "failed"), evt(366, "failed")])).map((r) => r[0]!.event_id);
    await sql`INSERT INTO public.access_logs (user_id, granted, created_at) VALUES
      (${user.id}, true, now() - interval '366 days'), (${user.id}, true, now() - interval '364 days')`;
    await runMaintenance();
    const left = (await sql`SELECT event_id FROM public.webhook_events WHERE event_id = ANY(${events})`).map((r) => r.event_id);
    expect(left.sort()).toEqual([events[1], events[2]].sort());
    expect(await sql`SELECT 1 FROM public.access_logs WHERE user_id = ${user.id}`).toHaveLength(1);
    await sql`DELETE FROM public.webhook_events WHERE event_id = ANY(${events})`;
  });
});

describe("reminders", () => {
  const sentTo = (email: string) => vi.mocked(sendEmail).mock.calls.filter(([m]) => m.to === email);
  const run = () => runReminders({ dryRun: false, appUrl: "http://localhost:3000" });

  it("sends one e-mail per period, also when the job runs twice at once", async () => {
    const m = await newMember({ endsInDays: 2 });
    await Promise.all([run(), run()]);
    await run();
    expect(sentTo(m.user.email)).toHaveLength(1);
  });

  it("writes in the language of the member", async () => {
    const [en, tr] = [await newMember({ endsInDays: 2 }), await newMember({ endsInDays: 2 })];
    await sql`UPDATE public.users SET locale = 'tr' WHERE id = ${tr.user.id}`;
    await run();
    const mail = (m: typeof en) => sentTo(m.user.email)[0]![0];
    expect(mail(en).subject).toMatch(/^Your membership renews on \d+ \w+ \d{4}$/);
    expect(mail(en).text).toContain("Your Pulse Yearly membership will renew automatically");
    expect(mail(en).text).toContain("₺8,999.00 / year");
    expect(mail(en).text).toContain("http://localhost:3000/dashboard");
    expect(mail(tr).subject).toMatch(/^Üyeliğin .+ tarihinde yenilenecek$/);
    expect(mail(tr).text).toContain("₺8.999,00 / yıl");
    expect(mail(tr).text).toContain("http://localhost:3000/tr/dashboard");
    expect(mail(tr).html).toContain('<html lang="tr">');
  });

  it("takes over a reminder whose run died before sending", async () => {
    const m = await newMember({ endsInDays: 2 });
    const claim = (age: string) => sql`INSERT INTO public.subscription_reminders (subscription_id, kind, period_end, sent_at)
      SELECT id, 'renewal', current_period_end, now() - ${age}::interval FROM public.subscriptions WHERE id = ${m.subscriptionId}
      ON CONFLICT (subscription_id, kind, period_end) DO UPDATE SET sent_at = excluded.sent_at`;
    await claim("10 minutes");
    await run();
    expect(sentTo(m.user.email)).toHaveLength(0);
    await claim("2 hours");
    await run();
    expect(sentTo(m.user.email)).toHaveLength(1);
  });
});
