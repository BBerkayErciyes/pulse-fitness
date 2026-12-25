import { randomUUID } from "node:crypto";
import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { GET, POST } from "@/app/api/gate/verify/route";
import { POST as legacyPOST } from "@/app/api/access/validate/route";
import { hashGateKey, newGateKey } from "@/lib/access/gate-auth";
import { decideGateEntry } from "@/lib/access/gate-decision";
import { recordManualBypass } from "@/lib/access/manual-bypass";
import { issueAccessToken } from "@/lib/access/token";
import { DAY, newMember, newUser, sql } from "./helpers";

const token = async (userId: string) => (await issueAccessToken(userId)).token;
const sharedKey = process.env.GATE_API_KEY!;

async function scan(body: string, { key = sharedKey as string | null, headers = {} as Record<string, string>, json = true } = {}) {
  const res = await POST(
    new Request("http://localhost/api/gate/verify", {
      method: "POST",
      body,
      headers: {
        "content-type": json ? "application/json" : "text/plain",
        ...(key ? { authorization: `Bearer ${key}` } : {}),
        ...headers,
      },
    }),
  );
  return { status: res.status, ...((await res.json()) as { action: string; reason: string | null; message: string }) };
}
const logsOf = (userId: string) => sql`SELECT * FROM public.access_logs WHERE user_id = ${userId} ORDER BY created_at`;
/** Moves earlier entries out of the pass-back window. */
const age = (userId: string) => sql`UPDATE public.access_logs SET created_at = created_at - interval '10 minutes' WHERE user_id = ${userId}`;

describe("gate decision", () => {
  it("opens once per code", async () => {
    const { user } = await newMember();
    const qr = await token(user.id);
    expect(await scan(JSON.stringify({ token: qr, gate_id: "t1" }))).toMatchObject({ action: "open", message: "Hoş geldin, Test!" });
    expect(await scan(JSON.stringify({ token: qr, gate_id: "t1" }))).toMatchObject({ action: "deny", reason: "token_already_used" });
    expect((await logsOf(user.id)).map((l) => l.granted)).toEqual([true, false]);
  });

  it("refuses a second code of the same member for five minutes", async () => {
    const { user } = await newMember();
    expect(await decideGateEntry(await token(user.id), "t1")).toMatchObject({ granted: true });
    expect(await decideGateEntry(await token(user.id), "t1")).toEqual({ granted: false, reason: "recent_entry" });
    await age(user.id);
    expect(await decideGateEntry(await token(user.id), "t1")).toMatchObject({ granted: true });
  });

  it("opens one gate when codes are scanned at several gates at once", async () => {
    const { user } = await newMember();
    const codes = await Promise.all([1, 2, 3, 4].map(() => token(user.id)));
    const results = await Promise.all(codes.map((c, i) => decideGateEntry(c, `t${i}`)));
    expect(results.filter((r) => r.granted)).toHaveLength(1);
  });

  it("checks the subscription again after the code was issued", async () => {
    const { user, subscriptionId } = await newMember();
    const qr = await token(user.id);
    await sql`UPDATE public.subscriptions SET status = 'canceled', canceled_at = now() WHERE id = ${subscriptionId}`;
    expect(await decideGateEntry(qr, null)).toEqual({ granted: false, reason: "no_subscription" });
  });

  it("closes seven days after a failed payment", async () => {
    const { user, subscriptionId } = await newMember();
    // Dates come from the app clock, like in production: the exact boundary
    // would otherwise depend on the clock difference to the database.
    const overdueFor = (days: number) =>
      sql`UPDATE public.subscriptions SET status = 'past_due', past_due_since = ${new Date(Date.now() - days * DAY)} WHERE id = ${subscriptionId}`;
    await overdueFor(6);
    expect(await decideGateEntry(await token(user.id), null)).toMatchObject({ granted: true });
    await age(user.id);
    await overdueFor(7);
    expect(await decideGateEntry(await token(user.id), null)).toEqual({ granted: false, reason: "payment_overdue" });
  });

  it("rejects forged, expired and orphaned codes", async () => {
    const { user } = await newMember();
    const sign = (secret: string, exp: string | number) =>
      new SignJWT().setProtectedHeader({ alg: "HS256" }).setSubject(user.id).setJti(randomUUID())
        .setIssuer("pulse-fitness").setAudience("pulse-gate").setIssuedAt().setExpirationTime(exp)
        .sign(new TextEncoder().encode(secret));
    expect(await decideGateEntry(await sign("x".repeat(48), "30s"), null)).toMatchObject({ reason: "invalid_token" });
    expect(await decideGateEntry(await sign(process.env.ACCESS_TOKEN_SECRET!, Math.floor(Date.now() / 1000) - 60), null)).toMatchObject({ reason: "token_expired" });
    expect(await decideGateEntry(await token(randomUUID()), null)).toMatchObject({ reason: "user_not_found" });
  });
});

describe("gate endpoint", () => {
  it("needs a key and a readable body", async () => {
    expect(await scan("{}", { key: null })).toMatchObject({ status: 401, action: "deny" });
    expect(await scan("{}", { key: "wrong" })).toMatchObject({ status: 401, action: "deny" });
    expect(await scan("{}")).toMatchObject({ status: 400, action: "deny", reason: "bad_request" });
    expect(await scan("not json")).toMatchObject({ status: 400, action: "deny" });
  });

  it("reads raw scanner output", async () => {
    const { user } = await newMember();
    const res = await scan(`${await token(user.id)}\r\n`, { key: null, json: false, headers: { "x-gate-key": sharedKey, "x-gate-id": "raw" } });
    expect(res.action).toBe("open");
    expect((await logsOf(user.id))[0]!.gate_id).toBe("raw");
  });

  it("takes the gate name from a device key and stops at once when it is revoked", async () => {
    const { user } = await newMember();
    const key = newGateKey();
    const [device] = await sql`INSERT INTO public.gate_devices (name, key_hash) VALUES ('Test kapısı', ${hashGateKey(key)}) RETURNING id`;
    try {
      expect(await scan(JSON.stringify({ token: await token(user.id), gate_id: "forged name" }), { key })).toMatchObject({ action: "open" });
      expect((await logsOf(user.id))[0]!.gate_id).toBe("Test kapısı");
      const health = await GET(new Request("http://localhost", { headers: { "x-gate-key": key } }));
      expect(await health.json()).toMatchObject({ ok: true, gate: "Test kapısı" });

      await sql`UPDATE public.gate_devices SET revoked_at = now() WHERE id = ${device!.id}`;
      expect(await scan(JSON.stringify({ token: await token(user.id) }), { key })).toMatchObject({ status: 401, action: "deny" });
    } finally {
      await sql`DELETE FROM public.gate_devices WHERE id = ${device!.id}`;
    }
  });

  it("keeps the older endpoint working", async () => {
    const { user } = await newMember();
    const res = await legacyPOST(
      new Request("http://localhost", { method: "POST", headers: { authorization: `Bearer ${sharedKey}` }, body: JSON.stringify({ token: await token(user.id) }) }),
    );
    expect(await res.json()).toEqual({ access: true, user: "Test Üye" });
  });
});

describe("manual entry", () => {
  it("follows the subscription and consent rules and logs who did it", async () => {
    const { user } = await newMember();
    const staff = await newUser({ role: "staff" });
    const enter = () => recordManualBypass({ userId: user.id, actorId: staff.id, note: " telefonu yok " });
    expect(await enter()).toEqual({ ok: true, fullName: "Test Üye" });
    expect(await enter()).toEqual({ ok: false, reason: "duplicate" });
    expect((await logsOf(user.id))[0]).toMatchObject({ actor_id: staff.id, note: "telefonu yok", reason: "manual_bypass" });

    await age(user.id);
    await sql`DELETE FROM public.user_consents WHERE user_id = ${user.id}`;
    expect(await enter()).toEqual({ ok: false, reason: "consents_required" });

    const guest = await newUser();
    expect(await recordManualBypass({ userId: guest.id, actorId: staff.id, note: null })).toEqual({ ok: false, reason: "no_subscription" });
  });
});
