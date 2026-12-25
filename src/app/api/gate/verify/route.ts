import { translator } from "@/i18n/translator";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/i18n/config";
import { authenticateGate } from "@/lib/access/gate-auth";
import { decideGateEntry, MAX_GATE_ID_LENGTH, MAX_TOKEN_LENGTH, type DenyReason } from "@/lib/access/gate-decision";

/**
 * Turnstile endpoint for physical gate controllers.
 *
 *   POST /api/gate/verify
 *   Authorization: Bearer <gate key>          (or X-Gate-Key: <gate key>)
 *   Content-Type: application/json            {"token": "<scanned QR>", "gate_id": "main-1"}
 *            or   text/plain                  <scanned QR>   (+ optional X-Gate-Id header)
 *
 * With a per-device key the gate id comes from the key; `gate_id` is only
 * used with the shared GATE_API_KEY.
 *
 * Every response body carries `action`, so a controller only needs one rule:
 * open the relay iff action === "open". Anything else, including network and
 * server errors, means stay closed.
 *
 *   {"action":"open","reason":null,"message":"Welcome, Ada!"}
 *   {"action":"deny","reason":"invalid_token","message":"Invalid QR code."}
 *
 * `message` is for the display of the gate. It is in the language of the
 * Accept-Language header (en, tr) if the controller sends one, else in the
 * member's language, else in English.
 */

const HEADERS = { "Cache-Control": "no-store" };

type GateReason = DenyReason | "unauthorized" | "bad_request" | "gate_not_configured" | "server_error";

function displayLocale(request: Request, member?: Locale): Locale {
  const wanted = request.headers.get("accept-language")?.slice(0, 2).toLowerCase();
  return LOCALES.find((l) => l === wanted) ?? member ?? DEFAULT_LOCALE;
}

function deny(locale: Locale, reason: GateReason, status = 200) {
  return Response.json(
    { action: "deny", reason, message: translator(locale, "gate")(reason) },
    { status, headers: HEADERS },
  );
}

async function readScan(request: Request): Promise<{ token: string | null; gateId: string | null }> {
  const headerGateId = request.headers.get("x-gate-id");
  const contentType = request.headers.get("content-type") ?? "";
  let token: unknown = null;
  let gateId: unknown = headerGateId;

  if (contentType.includes("application/json")) {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    // `qr` is accepted as an alias; some scanner firmwares name the field that way.
    token = body?.token ?? body?.qr ?? null;
    gateId = body?.gate_id ?? headerGateId;
  } else {
    // Raw scanner output; trim the CR/LF many barcode readers append.
    token = (await request.text().catch(() => "")).trim();
  }

  const scanned = typeof token === "string" ? token.trim() : "";
  return {
    token: scanned.length > 0 && scanned.length <= MAX_TOKEN_LENGTH ? scanned : null,
    gateId: typeof gateId === "string" && gateId.trim() ? gateId.trim().slice(0, MAX_GATE_ID_LENGTH) : null,
  };
}

export async function POST(request: Request) {
  try {
    return await verify(request);
  } catch (err) {
    // Fail closed: a DB or config outage must never open the gate.
    console.error("[gate] verify failed:", err);
    return deny(displayLocale(request), "server_error", 500);
  }
}

async function verify(request: Request) {
  const auth = await authenticateGate(request);
  if (auth.status === "misconfigured") {
    console.error("[gate] no gate key exists; refusing all scans");
    return deny(displayLocale(request), "gate_not_configured", 503);
  }
  if (auth.status === "unauthorized") return deny(displayLocale(request), "unauthorized", 401);

  const { token, gateId } = await readScan(request);
  if (!token) return deny(displayLocale(request), "bad_request", 400);

  const decision = await decideGateEntry(token, auth.device ?? gateId);
  const locale = displayLocale(request, decision.locale);
  if (!decision.granted) return deny(locale, decision.reason);
  const t = translator(locale, "gate");
  return Response.json(
    { action: "open", reason: null, message: t("welcome", { name: decision.firstName || t("member") }) },
    { headers: HEADERS },
  );
}

/** Installer check: confirms reachability and the device key without scanning. */
export async function GET(request: Request) {
  const fail = (error: string, status: number) => Response.json({ ok: false, error }, { status, headers: HEADERS });
  try {
    const auth = await authenticateGate(request);
    if (auth.status === "misconfigured") return fail("gate_not_configured", 503);
    if (auth.status === "unauthorized") return fail("unauthorized", 401);
    return Response.json({ ok: true, gate: auth.device, serverTime: new Date().toISOString() }, { headers: HEADERS });
  } catch (err) {
    console.error("[gate] health check failed:", err);
    return fail("server_error", 500);
  }
}
