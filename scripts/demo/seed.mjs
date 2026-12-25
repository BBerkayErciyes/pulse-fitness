// Fills the local database and the fake Stripe server with made-up members.
// Removes earlier demo data first. Names and numbers are invented.
//   node --env-file=.env.demo scripts/demo/seed.mjs   (fake Stripe must be running)
import { connectLocal, createUser, fakeStripe } from "../lib/local.mjs";

const PASSWORD = "demo-pulse-2026";
const DOMAIN = "demo.example.com";
const DAY = 86_400_000;
const now = Date.now();
const at = (days) => new Date(now + days * DAY);
const unix = (date) => Math.floor(date.getTime() / 1000);

// Same numbers on every run, so screenshots and tests are repeatable.
let state = 20260101;
const random = () => {
  state = (state * 1664525 + 1013904223) % 4294967296;
  return state / 4294967296;
};
const pick = (list) => list[Math.floor(random() * list.length)];

const FIRST = ["Ayşe", "Mehmet", "Zeynep", "Emre", "Elif", "Can", "Deniz", "Burak", "Selin", "Kerem", "Ece", "Onur", "Derya", "Mert", "Nazlı", "Tolga"];
const LAST = ["Yılmaz", "Kaya", "Demir", "Şahin", "Çelik", "Yıldız", "Aydın", "Arslan", "Doğan", "Koç", "Kurt", "Özdemir"];
const GATES = ["Main entrance 1", "Main entrance 2"];

const sql = connectLocal();
try {
  await sql`DELETE FROM public.access_logs WHERE gate_id = ANY(${GATES}) OR user_id IN (SELECT id FROM auth.users WHERE email LIKE ${"%@" + DOMAIN})`;
  await sql`DELETE FROM auth.users WHERE email LIKE ${"%@" + DOMAIN}`;
  // Leftovers of interrupted test runs. This is always a local database.
  await sql`DELETE FROM auth.users WHERE email LIKE 'e2e-%@example.com' OR email LIKE 'test-%@example.com'`;
  await sql`DELETE FROM public.access_logs WHERE user_id IS NULL`;
  await sql`DELETE FROM public.webhook_events`;
  await fakeStripe("POST", "/test/reset");

  /** kind: active | ending | past_due | overdue | frozen | was_frozen | canceled | none */
  async function member({ email, firstName, lastName, plan = "monthly", kind, role = "member", joined = -30 }) {
    const userId = await createUser(sql, {
      email: `${email}@${DOMAIN}`, password: PASSWORD, firstName, lastName, role, createdAt: at(joined),
      phone: `+90555${String(Math.floor(random() * 1e7)).padStart(7, "0")}`,
    });
    if (kind === "none") return { userId, canEnter: false };

    const customer = await fakeStripe("POST", "/v1/customers", { email: `${email}@${DOMAIN}`, metadata: { user_id: userId } });
    await sql`UPDATE public.users SET stripe_customer_id = ${customer.id} WHERE id = ${userId}`;
    const length = plan === "yearly" ? 365 : 30;
    // Past due: the new period began when the payment failed.
    const age = kind === "past_due" ? 2 : kind === "overdue" ? 12 : Math.min(-joined, length - 4) * (0.2 + random() * 0.7);
    let start = at(-age);
    let end = at(length - age);
    let sub = await fakeStripe("POST", "/test/subscriptions", {
      customer: customer.id, price: `price_demo_${plan}`, metadata: { user_id: userId },
      start: unix(start), period_end: unix(end), send: false,
      status: kind === "past_due" || kind === "overdue" ? "past_due" : "active",
    });

    let freeze = null;
    if (kind === "frozen") freeze = { from: at(-3), until: at(11), days: 14 };
    if (kind === "was_frozen") freeze = { from: at(-20), until: at(-13), days: 7 };
    if (freeze) {
      freeze.base = end;
      end = new Date(end.getTime() + (freeze.until - freeze.from));
      start = freeze.from;
      sub = await fakeStripe("POST", `/v1/subscriptions/${sub.id}`, { trial_end: unix(end), proration_behavior: "none" });
    }
    if (kind === "ending") sub = await fakeStripe("POST", `/v1/subscriptions/${sub.id}`, { cancel_at_period_end: true });
    if (kind === "canceled") sub = await fakeStripe("DELETE", `/v1/subscriptions/${sub.id}`);

    const status = kind === "canceled" ? "canceled" : kind === "past_due" || kind === "overdue" ? "past_due" : "active";
    const [row] = await sql`
      INSERT INTO public.subscriptions (user_id, stripe_subscription_id, plan_id, status, current_period_start, current_period_end,
        cancel_at_period_end, canceled_at, past_due_since, created_at)
      VALUES (${userId}, ${sub.id}, ${`price_demo_${plan}`}, ${status}, ${new Date(unix(start) * 1000)}, ${new Date(unix(end) * 1000)},
        ${kind === "ending"}, ${kind === "canceled" ? at(0) : null}, ${status === "past_due" ? start : null}, ${at(joined)})
      RETURNING id`;
    if (freeze) {
      const [f] = await sql`
        INSERT INTO public.subscription_freezes (subscription_id, user_id, status, requested_days, frozen_from, frozen_until, base_period_end)
        VALUES (${row.id}, ${userId}, 'applied', ${freeze.days}, ${new Date(unix(freeze.from) * 1000)}, ${new Date(unix(freeze.until) * 1000)}, ${new Date(unix(freeze.base) * 1000)})
        RETURNING id`;
      await fakeStripe("POST", `/v1/subscriptions/${sub.id}`, {
        metadata: {
          freeze_id: f.id, freeze_days: freeze.days, freeze_from: unix(freeze.from), freeze_until: unix(freeze.until),
          freeze_base_period_end: unix(freeze.base),
        },
      });
    }
    return { userId, canEnter: !["canceled", "overdue", "frozen"].includes(kind), joined };
  }

  await member({ email: "admin", firstName: "Defne", lastName: "Admin", role: "admin", kind: "none", joined: -200 });
  await member({ email: "staff", firstName: "Kaan", lastName: "Staff", role: "staff", kind: "none", joined: -150 });
  const members = [
    await member({ email: "member", firstName: "Ada", lastName: "Sample", plan: "yearly", kind: "active", joined: -120 }),
    await member({ email: "new", firstName: "Mina", lastName: "Sample", kind: "none", joined: -1 }),
    await member({ email: "frozen", firstName: "Buse", lastName: "Sample", plan: "yearly", kind: "frozen", joined: -100 }),
    await member({ email: "past-due", firstName: "Cem", lastName: "Sample", kind: "past_due", joined: -62 }),
    await member({ email: "canceled", firstName: "Pelin", lastName: "Sample", kind: "canceled", joined: -90 }),
  ];
  const KINDS = ["active", "active", "active", "active", "active", "active", "ending", "past_due", "overdue", "was_frozen", "canceled", "none"];
  for (let i = 0; i < 36; i++) {
    members.push(
      await member({
        email: `member${i + 1}`, firstName: pick(FIRST), lastName: pick(LAST),
        plan: random() < 0.35 ? "yearly" : "monthly", kind: KINDS[i % KINDS.length], joined: -Math.floor(20 + random() * 200),
      }),
    );
  }

  // Sixty days of gate traffic, mostly mornings and evenings.
  const logs = [];
  for (let day = 60; day >= 0; day--) {
    for (const m of members) {
      if (!m.canEnter || day > -m.joined || random() > 0.4) continue;
      const time = new Date(now - day * DAY);
      time.setUTCHours(random() < 0.35 ? 5 + Math.floor(random() * 3) : 14 + Math.floor(random() * 5), Math.floor(random() * 60), Math.floor(random() * 60), 0);
      if (time > now) continue;
      const denied = random() < 0.06;
      logs.push({
        user_id: m.userId, gate_id: pick(GATES), granted: !denied,
        reason: denied ? pick(["token_expired", "token_already_used", "recent_entry"]) : null, created_at: time,
      });
    }
  }
  for (let i = 0; i < logs.length; i += 500) await sql`INSERT INTO public.access_logs ${sql(logs.slice(i, i + 500))}`;
  console.log(`[seed] ${members.length} members, ${logs.length} gate logs. Password of every account: ${PASSWORD}`);
} finally {
  await sql.end();
}
