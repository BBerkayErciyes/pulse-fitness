import Stripe from "stripe";

let client: Stripe | undefined;

/**
 * STRIPE_API_BASE points the SDK at the local fake Stripe server used by tests
 * and offline development (scripts/fake-stripe). It is refused for anything
 * but a test key, so a live key can never be sent to another host.
 */
function apiBase(secretKey: string): Pick<Stripe.StripeConfig, "host" | "port" | "protocol"> {
  const base = process.env.STRIPE_API_BASE;
  if (!base) return {};
  if (!secretKey.startsWith("sk_test_")) {
    throw new Error("STRIPE_API_BASE may only be used with an sk_test_ key");
  }
  const url = new URL(base);
  const protocol = url.protocol === "http:" ? "http" : "https";
  return { host: url.hostname, port: url.port || (protocol === "http" ? "80" : "443"), protocol };
}

// Created on first use so `next build` does not need runtime secrets.
// API version is pinned by the installed SDK (stripe@23 → 2026-09-30.endive);
// bump it deliberately together with the package.
export function getStripe(): Stripe {
  if (!client) {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey) {
      throw new Error("STRIPE_SECRET_KEY is not set");
    }
    client = new Stripe(secretKey, {
      appInfo: { name: "pulse-fitness" },
      // Calls are made while a database transaction is open; the SDK default of
      // 80 seconds would pin a connection for that long.
      timeout: 10_000,
      maxNetworkRetries: 1,
      ...apiBase(secretKey),
    });
  }
  return client;
}

export const isMissingInStripe = (err: unknown) =>
  err instanceof Stripe.errors.StripeInvalidRequestError && err.code === "resource_missing";
