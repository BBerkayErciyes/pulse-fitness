"use server";

import { translator } from "@/i18n/translator";
import { getActionLocale } from "@/i18n/action-locale";
import { and, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { authUsers } from "drizzle-orm/supabase";
import { POST as verifyAtGate } from "@/app/api/gate/verify/route";
import { getDb } from "@/db";
import { accessLogs, users } from "@/db/schema";
import { REENTRY_BLOCK_SECONDS } from "@/lib/access/rules";
import { ACCESS_TOKEN_TTL_SECONDS, issueAccessToken, verifyAccessToken } from "@/lib/access/token";
import { DEMO_ACCOUNTS, demoEmail, isDemoMode } from "@/lib/demo";

// These actions work without a login. Each one therefore checks demo mode and
// touches only the seeded demo accounts, never another member.

const profile = alias(users, "profile");

async function demoUserId(key: unknown): Promise<string | null> {
  if (!isDemoMode() || !DEMO_ACCOUNTS.some((a) => a.key === key)) return null;
  // Both tables are called "users", so one of them needs another name.
  const [row] = await getDb()
    .select({ id: profile.id })
    .from(profile)
    .innerJoin(authUsers, eq(authUsers.id, profile.id))
    .where(and(eq(authUsers.email, demoEmail(String(key))), eq(profile.role, "member")));
  return row?.id ?? null;
}

/**
 * A code for a demo member. The member panel refuses to issue one without a
 * valid membership; the simulator does not, to show that the gate checks again.
 */
export async function issueDemoCode(key: string): Promise<{ token: string; ttlSeconds: number } | null> {
  const userId = await demoUserId(key);
  if (!userId) return null;
  const { token } = await issueAccessToken(userId);
  return { token, ttlSeconds: ACCESS_TOKEN_TTL_SECONDS };
}

export interface GateAnswer {
  status: number;
  body: { action: string; reason: string | null; message: string };
}

/** Sends the code through the real gate endpoint, as a turnstile controller would. */
export async function scanDemoCode(key: string, token: string): Promise<GateAnswer | null> {
  const userId = await demoUserId(key);
  if (!userId || typeof token !== "string") return null;
  const verified = await verifyAccessToken(token);
  // Expired and altered codes carry no member; the endpoint refuses them.
  if (verified.ok && verified.userId !== userId) return null;

  const locale = await getActionLocale();
  const response = await verifyAtGate(
    new Request("http://gate.local/api/gate/verify", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.GATE_API_KEY}`, "accept-language": locale },
      body: JSON.stringify({ token, gate_id: translator(locale, "demo")("gateId") }),
    }),
  );
  return { status: response.status, body: await response.json() };
}

/** Moves the demo member's entries back in time, past the re-entry block. */
export async function skipReentryBlock(key: string): Promise<boolean> {
  const userId = await demoUserId(key);
  if (!userId) return false;
  await getDb()
    .update(accessLogs)
    .set({ createdAt: sql`${accessLogs.createdAt} - make_interval(secs => ${REENTRY_BLOCK_SECONDS})` })
    .where(and(eq(accessLogs.userId, userId), sql`${accessLogs.createdAt} > now() - make_interval(secs => ${REENTRY_BLOCK_SECONDS})`));
  return true;
}
