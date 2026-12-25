// A small stateful stand-in for the parts of Stripe this app uses, for tests
// and offline demos. The app talks to it through the real Stripe SDK when
// STRIPE_API_BASE points here. It is not a Stripe emulator: it implements the
// calls in this repository and refuses everything else with a 404.
//
//   node scripts/fake-stripe/server.mjs
//     FAKE_STRIPE_PORT       default 12111
//     FAKE_STRIPE_STATE      optional JSON file, keeps state across restarts
//     STRIPE_WEBHOOK_URL     where events are sent (default the local app), or "off"
//     STRIPE_WEBHOOK_SECRET  signs them, same value as the app
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname } from "node:path";
import { checkoutPage, invoicePage, portalPage } from "./pages.mjs";

const PORT = Number(process.env.FAKE_STRIPE_PORT ?? 12111);
const BASE = `http://localhost:${PORT}`;
const STATE_FILE = process.env.FAKE_STRIPE_STATE;
const WEBHOOK_URL = process.env.STRIPE_WEBHOOK_URL ?? "http://localhost:3000/api/webhooks/stripe";
const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET ?? "whsec_local";
const DAY = 86_400;

const PRICES = {
  price_demo_monthly: { amount: 99900, interval: "month", product: "Pulse Monthly" },
  price_demo_yearly: { amount: 899900, interval: "year", product: "Pulse Yearly" },
};

const empty = () => ({ customers: {}, sessions: {}, subscriptions: {}, invoices: {}, portals: {}, idempotency: {} });
let db = STATE_FILE && existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, "utf8")) : empty();
if (STATE_FILE) mkdirSync(dirname(STATE_FILE), { recursive: true });
const save = () => STATE_FILE && writeFileSync(STATE_FILE, JSON.stringify(db));

const now = () => Math.floor(Date.now() / 1000);
const newId = (prefix) => `${prefix}_${randomBytes(12).toString("hex")}`;

class ApiError extends Error {
  constructor(status, code, message, type = "invalid_request_error") {
    super(message);
    Object.assign(this, { status, code, type });
  }
}
const missing = (kind, id) => new ApiError(404, "resource_missing", `No such ${kind}: '${id}'`);
const find = (kind, id) => db[`${kind}s`][id] ?? (() => { throw missing(kind, id); })();
const list = (data) => ({ object: "list", data, has_more: false, url: "/v1" });

function addInterval(from, interval) {
  const d = new Date(from * 1000);
  if (interval === "year") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return Math.floor(d.getTime() / 1000);
}

function price(id) {
  const p = PRICES[id];
  if (!p) throw missing("price", id);
  return {
    id, object: "price", active: true, currency: "try", unit_amount: p.amount, nickname: null, type: "recurring",
    recurring: { interval: p.interval, interval_count: 1, usage_type: "licensed" },
    product: { id: `prod_${p.interval}`, object: "product", name: p.product, active: true },
  };
}

function addInvoice(sub, amount, status, created = now()) {
  const id = newId("in");
  db.invoices[id] = {
    id, object: "invoice", customer: sub.customer, number: `DEMO-${String(Object.keys(db.invoices).length + 1).padStart(4, "0")}`,
    status, currency: "try", total: amount, amount_paid: status === "paid" ? amount : 0, amount_due: amount, created,
    hosted_invoice_url: `${BASE}/invoice/${id}`, invoice_pdf: `${BASE}/invoice/${id}`,
  };
}

function createSubscription({ customer, priceId, metadata = {}, start = now(), status = "active", periodEnd }) {
  const p = price(priceId);
  const id = newId("sub");
  const sub = {
    id, object: "subscription", customer, status, metadata, created: start, start_date: start,
    billing_cycle_anchor: start, cancel_at: null, cancel_at_period_end: false, canceled_at: null, ended_at: null,
    trial_start: null, trial_end: null, pause_collection: null, cancellation_details: { comment: null },
    items: list([{
      id: newId("si"), object: "subscription_item", price: { ...p, product: p.product.id }, quantity: 1,
      current_period_start: start, current_period_end: periodEnd ?? addInterval(start, p.recurring.interval),
    }]),
  };
  db.subscriptions[id] = sub;
  addInvoice(sub, p.unit_amount, "paid", start);
  return sub;
}

const setPeriodEnd = (sub, end) => {
  sub.items.data[0].current_period_end = end;
  if (sub.cancel_at_period_end) sub.cancel_at = end;
};

function updateSubscription(sub, p) {
  if (sub.status === "canceled") throw new ApiError(400, "resource_missing", "A canceled subscription can only update its cancellation_details.");
  if (p.trial_end !== undefined) {
    const end = Number(p.trial_end);
    if (!Number.isInteger(end) || end <= now()) throw new ApiError(400, "parameter_invalid", "trial_end must be a future timestamp");
    if (end > sub.billing_cycle_anchor + 2 * 366 * DAY) throw new ApiError(400, "parameter_invalid", "trial_end is too far in the future");
    if (p.proration_behavior !== "none") throw new ApiError(400, "parameter_invalid", "this fake only supports proration_behavior=none");
    Object.assign(sub, { status: "trialing", trial_start: now(), trial_end: end, billing_cycle_anchor: end });
    sub.items.data[0].current_period_start = now();
    setPeriodEnd(sub, end);
    addInvoice(sub, 0, "paid");
  }
  if (p.cancel_at !== undefined) Object.assign(sub, { cancel_at: p.cancel_at === "" ? null : Number(p.cancel_at), cancel_at_period_end: false });
  if (p.cancel_at_period_end !== undefined) {
    const on = p.cancel_at_period_end === "true";
    Object.assign(sub, {
      cancel_at_period_end: on,
      cancel_at: on ? sub.items.data[0].current_period_end : null,
      canceled_at: on ? now() : null,
    });
  }
  if (p.pause_collection !== undefined) {
    sub.pause_collection = p.pause_collection === "" ? null : { behavior: p.pause_collection.behavior, resumes_at: Number(p.pause_collection.resumes_at) || null };
  }
  if (p.cancellation_details) sub.cancellation_details = p.cancellation_details;
  for (const [k, v] of Object.entries(p.metadata ?? {})) {
    if (v === "") delete sub.metadata[k];
    else sub.metadata[k] = v;
  }
  return sub;
}

const cancelNow = (sub) => Object.assign(sub, { status: "canceled", canceled_at: now(), ended_at: now() });

/** Ends the current period now: renew, fail the renewal, or end a canceled one. */
function advance(sub, paymentFails) {
  const item = sub.items.data[0];
  const amount = item.price.unit_amount;
  if (sub.cancel_at_period_end) return cancelNow(sub);
  item.current_period_start = now();
  item.current_period_end = addInterval(now(), item.price.recurring.interval);
  sub.billing_cycle_anchor = now();
  sub.status = paymentFails ? "past_due" : "active";
  addInvoice(sub, amount, paymentFails ? "open" : "paid");
  return sub;
}

// --- webhooks -------------------------------------------------------------
const inFlight = new Set();
function send(type, object) {
  if (WEBHOOK_URL === "off") return;
  const event = { id: newId("evt"), object: "event", api_version: "2026-09-30.endive", created: now(), type, livemode: false, data: { object: structuredClone(object) } };
  const attempt = async (n) => {
    const t = now();
    const body = JSON.stringify(event);
    const signature = `t=${t},v1=${createHmac("sha256", WEBHOOK_SECRET).update(`${t}.${body}`).digest("hex")}`;
    const res = await fetch(WEBHOOK_URL, { method: "POST", headers: { "content-type": "application/json", "stripe-signature": signature }, body }).catch(() => null);
    if (res?.ok) return;
    if (n >= 3) return console.error(`[fake-stripe] gave up on ${type} ${event.id} (${res?.status ?? "no answer"})`);
    await new Promise((r) => setTimeout(r, 300 * 2 ** n));
    return attempt(n + 1);
  };
  const job = attempt(0).finally(() => inFlight.delete(job));
  inFlight.add(job);
}
const updated = (sub) => (send(sub.status === "canceled" ? "customer.subscription.deleted" : "customer.subscription.updated", sub), sub);

// --- API routes -----------------------------------------------------------
const api = {
  "GET /v1/prices/:id": ({ id }) => price(id),
  "POST /v1/customers": (_, p) => {
    const id = newId("cus");
    return (db.customers[id] = { id, object: "customer", email: p.email ?? null, metadata: p.metadata ?? {}, created: now() });
  },
  "GET /v1/customers/:id": ({ id }) => find("customer", id),
  "POST /v1/customers/:id": ({ id }, p) => Object.assign(find("customer", id), p.email ? { email: p.email } : {}),
  "DELETE /v1/customers/:id": ({ id }) => {
    find("customer", id);
    for (const sub of Object.values(db.subscriptions)) if (sub.customer === id && sub.status !== "canceled") updated(cancelNow(sub));
    db.customers[id] = { id, object: "customer", deleted: true };
    return db.customers[id];
  },
  "POST /v1/checkout/sessions": (_, p) => {
    find("customer", p.customer);
    const id = newId("cs_test");
    const item = p.line_items["0"];
    price(item.price);
    return (db.sessions[id] = {
      id, object: "checkout.session", mode: p.mode, status: "open", payment_status: "unpaid", customer: p.customer,
      client_reference_id: p.client_reference_id ?? null, metadata: p.metadata ?? {}, subscription: null,
      url: `${BASE}/checkout/${id}`, success_url: p.success_url, cancel_url: p.cancel_url, locale: p.locale ?? null, created: now(),
      fake: { priceId: item.price, metadata: p.subscription_data?.metadata ?? {} },
    });
  },
  "GET /v1/checkout/sessions": (_, p) => list(Object.values(db.sessions).filter((s) => s.customer === p.customer && (!p.status || s.status === p.status))),
  "GET /v1/checkout/sessions/:id": ({ id }) => find("session", id),
  "POST /v1/checkout/sessions/:id/expire": ({ id }) => {
    const s = find("session", id);
    if (s.status !== "open") throw new ApiError(400, "resource_invalid_state", "Only open Checkout Sessions can be expired.");
    return Object.assign(s, { status: "expired", url: null });
  },
  "GET /v1/subscriptions": (_, p) => list(Object.values(db.subscriptions).filter((s) => (!p.customer || s.customer === p.customer) && (p.status === "all" || s.status !== "canceled"))),
  "GET /v1/subscriptions/:id": ({ id }) => find("subscription", id),
  "POST /v1/subscriptions/:id": ({ id }, p) => updated(updateSubscription(find("subscription", id), p)),
  "DELETE /v1/subscriptions/:id": ({ id }, p) => {
    const sub = find("subscription", id);
    if (sub.status === "canceled") throw missing("subscription", id);
    if (p.cancellation_details) sub.cancellation_details = p.cancellation_details;
    return updated(cancelNow(sub));
  },
  "GET /v1/invoices": (_, p) => list(Object.values(db.invoices).filter((i) => i.customer === p.customer).sort((a, b) => b.created - a.created).slice(0, Number(p.limit ?? 10))),
  "POST /v1/billing_portal/sessions": (_, p) => {
    find("customer", p.customer);
    const id = newId("bps");
    return (db.portals[id] = { id, object: "billing_portal.session", customer: p.customer, return_url: p.return_url, locale: p.locale ?? null, url: `${BASE}/portal/${id}`, created: now() });
  },

  // Controls for tests and the demo seed; nothing like them exists in Stripe.
  "GET /test/health": () => ({ ok: true }),
  "POST /test/reset": () => ((db = empty()), { ok: true }),
  "POST /test/idle": async () => (await Promise.all(inFlight), { ok: true }),
  "POST /test/subscriptions": (_, p) => {
    const sub = createSubscription({
      customer: p.customer, priceId: p.price, metadata: p.metadata, status: p.status ?? "active",
      ...(p.start ? { start: Number(p.start) } : {}), ...(p.period_end ? { periodEnd: Number(p.period_end) } : {}),
    });
    if (p.send !== "false") send("customer.subscription.created", sub);
    return sub;
  },
  "POST /test/subscriptions/:id/advance": ({ id }, p) => updated(advance(find("subscription", id), p.payment === "fail")),
  // Changes state without telling the app, like a webhook that never arrives.
  "POST /test/subscriptions/:id/silent": ({ id }, p) => {
    const sub = find("subscription", id);
    if (p.status) sub.status = p.status;
    if (p.period_end) sub.items.data[0].current_period_end = Number(p.period_end);
    return sub;
  },
  "POST /test/subscriptions/:id/send": ({ id }) => updated(find("subscription", id)),
};

// --- hosted pages ---------------------------------------------------------
const redirect = (location) => ({ redirect: location });
const pages = {
  "GET /checkout/:id": ({ id }) => ({ html: checkoutPage(find("session", id), db.sessions[id].status === "open" ? price(db.sessions[id].fake.priceId) : null) }),
  "POST /checkout/:id": ({ id }, p) => {
    const s = find("session", id);
    if (s.status !== "open") return { html: checkoutPage(s, null) };
    if (p.action !== "pay") return redirect(s.cancel_url);
    const sub = createSubscription({ customer: s.customer, priceId: s.fake.priceId, metadata: s.fake.metadata });
    Object.assign(s, { status: "complete", payment_status: "paid", subscription: sub.id, url: null });
    send("customer.subscription.created", sub);
    send("checkout.session.completed", s);
    return redirect(s.success_url);
  },
  "GET /portal/:id": ({ id }) => {
    const portal = find("portal", id);
    const own = (x) => x.customer === portal.customer;
    return { html: portalPage(portal, Object.values(db.subscriptions).filter(own), Object.values(db.invoices).filter(own)) };
  },
  "POST /portal/:id": ({ id }, p) => {
    const portal = find("portal", id);
    const sub = find("subscription", p.subscription);
    if (sub.customer !== portal.customer) throw missing("subscription", p.subscription);
    if (p.action === "cancel") updated(updateSubscription(sub, { cancel_at_period_end: "true" }));
    if (p.action === "resume") updated(updateSubscription(sub, { cancel_at_period_end: "false" }));
    if (p.action === "pay" && sub.status === "past_due") updated(Object.assign(sub, { status: "active" }));
    return redirect(`/portal/${id}`);
  },
  "GET /invoice/:id": ({ id }) => ({ html: invoicePage(find("invoice", id)) }),
};

// --- HTTP -----------------------------------------------------------------
/** Decodes Stripe's form encoding: a[b][0]=c -> { a: { b: { 0: "c" } } }. */
function decode(text) {
  const out = Object.create(null);
  for (const [key, value] of new URLSearchParams(text)) {
    const path = key.replaceAll("]", "").split("[");
    if (path.some((k) => k === "__proto__" || k === "constructor")) continue;
    let node = out;
    for (const k of path.slice(0, -1)) node = node[k] ??= Object.create(null);
    node[path.at(-1)] = value;
  }
  return out;
}

const compile = (table) =>
  Object.entries(table).map(([key, handler]) => {
    const [method, path] = key.split(" ");
    return { method, handler, re: new RegExp(`^${path.replace(/:(\w+)/g, "(?<$1>[^/]+)")}$`) };
  });
const apiRoutes = compile(api);
const pageRoutes = compile(pages);

createServer(async (req, res) => {
  const url = new URL(req.url, BASE);
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks).toString("utf8");
  const params = decode(req.method === "POST" ? body : url.search.slice(1) || body);
  const match = (routes) => {
    for (const r of routes) {
      const m = r.method === req.method && r.re.exec(url.pathname);
      if (m) return () => r.handler(m.groups ?? {}, params);
    }
  };
  const json = (status, data) => res.writeHead(status, { "content-type": "application/json", "request-id": newId("req") }).end(JSON.stringify(data));

  try {
    const page = match(pageRoutes);
    if (page) {
      const out = await page();
      save();
      if (out.redirect) return res.writeHead(303, { location: out.redirect }).end();
      return res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(out.html);
    }
    const handler = match(apiRoutes);
    if (!handler) throw new ApiError(404, "url_invalid", `Not implemented by the fake: ${req.method} ${url.pathname}`);
    if (url.pathname.startsWith("/v1/") && !/^Bearer sk_test_/.test(req.headers.authorization ?? "")) {
      throw new ApiError(401, "api_key_invalid", "Invalid API Key", "authentication_error");
    }
    const key = req.method === "POST" && req.headers["idempotency-key"];
    const seen = key && db.idempotency[key];
    if (seen) {
      if (seen.body !== body) throw new ApiError(400, "idempotency_key_in_use", "Keys for idempotent requests can only be used with the same parameters.", "idempotency_error");
      return json(200, seen.result);
    }
    const result = structuredClone(await handler());
    if (key) db.idempotency[key] = { body, result };
    save();
    json(200, result);
  } catch (err) {
    if (!(err instanceof ApiError)) console.error("[fake-stripe]", err);
    json(err.status ?? 500, { error: { type: err.type ?? "api_error", code: err.code, message: err.message } });
  }
}).listen(PORT, () => console.log(`[fake-stripe] listening on ${BASE}, events go to ${WEBHOOK_URL}`));
