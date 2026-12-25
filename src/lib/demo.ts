import type { Key } from "@/i18n/translate";

/**
 * Demo mode shows invented accounts, a notice on every page and the turnstile
 * simulator. It is off unless DEMO_MODE is exactly "1".
 */
export const isDemoMode = () => process.env.DEMO_MODE === "1";

export const DEMO_DOMAIN = "demo.example.com";
export const DEMO_PASSWORD = "demo-pulse-2026";

/** Accounts created by scripts/demo/seed.mjs. `note` is a key of the "demo" messages. */
export const DEMO_ACCOUNTS = [
  { key: "member", name: "Ada", note: "member", login: true },
  { key: "past-due", name: "Cem", note: "pastDue", login: true },
  { key: "member9", name: null, note: "overdue", login: false },
  { key: "frozen", name: "Buse", note: "frozen", login: true },
  { key: "canceled", name: "Pelin", note: "canceled", login: true },
  { key: "new", name: "Mina", note: "new", login: true },
] as const satisfies { key: string; name: string | null; note: Key<"demo">; login: boolean }[];

export type DemoAccountKey = (typeof DEMO_ACCOUNTS)[number]["key"];
export const demoEmail = (key: string) => `${key}@${DEMO_DOMAIN}`;
