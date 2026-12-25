import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { gateDevices } from "@/db/schema";

const digest = (value: string) => createHash("sha256").update(value).digest();
export const hashGateKey = (key: string) => digest(key).toString("hex");

export type GateAuth =
  /** `device` is null for the shared key, where the caller names the gate itself. */
  | { status: "ok"; device: string | null }
  | { status: "unauthorized" }
  | { status: "misconfigured" };

/**
 * Gate hardware authenticates with `Authorization: Bearer <key>`, or
 * `X-Gate-Key: <key>` for controllers that cannot set Authorization. Without
 * a key anyone could probe tokens and harvest member names.
 *
 * Keys are issued per device under /admin/gates and can be revoked one by
 * one. GATE_API_KEY is an optional shared key for existing installations.
 */
export async function authenticateGate(request: Request): Promise<GateAuth> {
  const provided =
    request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] ?? request.headers.get("x-gate-key");
  const shared = process.env.GATE_API_KEY;

  if (provided) {
    // Hashing first gives equal-length buffers, as timingSafeEqual requires.
    if (shared && timingSafeEqual(digest(provided), digest(shared))) return { status: "ok", device: null };

    const [device] = await getDb()
      .select({ id: gateDevices.id, name: gateDevices.name })
      .from(gateDevices)
      .where(and(eq(gateDevices.keyHash, hashGateKey(provided)), isNull(gateDevices.revokedAt)));
    if (device) {
      await getDb()
        .update(gateDevices)
        .set({ lastSeenAt: sql`now()` })
        // Once a minute is enough to see that a device is alive.
        .where(and(eq(gateDevices.id, device.id), sql`coalesce(${gateDevices.lastSeenAt}, 'epoch') < now() - interval '1 minute'`));
      return { status: "ok", device: device.name };
    }
    return { status: "unauthorized" };
  }

  if (!shared) {
    const [any] = await getDb().select({ id: gateDevices.id }).from(gateDevices).limit(1);
    if (!any) return { status: "misconfigured" };
  }
  return { status: "unauthorized" };
}

export const newGateKey = () => `gate_${randomBytes(32).toString("hex")}`;
