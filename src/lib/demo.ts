/**
 * Demo mode shows invented accounts, a notice on every page and the turnstile
 * simulator. It is off unless DEMO_MODE is exactly "1".
 */
export const isDemoMode = () => process.env.DEMO_MODE === "1";

export const DEMO_DOMAIN = "demo.example.com";
export const DEMO_PASSWORD = "demo-pulse-2026";

/** Accounts created by scripts/demo/seed.mjs. */
export const DEMO_ACCOUNTS = [
  { key: "uye", label: "Ada", note: "Yıllık üye", login: true },
  { key: "geciken", label: "Cem", note: "Ödemesi 2 gün gecikmiş", login: true },
  { key: "uye9", label: "Gecikmiş üye", note: "Ödemesi 12 gün gecikmiş", login: false },
  { key: "donuk", label: "Buse", note: "Üyeliği dondurulmuş", login: true },
  { key: "eski", label: "Pelin", note: "Üyeliği iptal edilmiş", login: true },
  { key: "yeni", label: "Yağız", note: "Henüz paket almamış", login: true },
] as const;

export type DemoAccountKey = (typeof DEMO_ACCOUNTS)[number]["key"];
export const demoEmail = (key: string) => `${key}@${DEMO_DOMAIN}`;
