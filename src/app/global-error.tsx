"use client";

import { useEffect } from "react";
import { DEFAULT_LOCALE, splitLocale } from "@/i18n/config";
import { enErrors, trErrors } from "@/i18n/messages/errors";

const TEXTS = { en: enErrors, tr: trErrors };

// Replaces the root layout, so it can rely on neither the stylesheet, the
// fonts nor the i18n provider.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  const locale = typeof window === "undefined" ? DEFAULT_LOCALE : splitLocale(window.location.pathname).locale;
  const t = TEXTS[locale];
  return (
    <html lang={locale} suppressHydrationWarning>
      <body
        style={{
          minHeight: "100vh", margin: 0, display: "grid", placeContent: "center", justifyItems: "center", gap: 12,
          padding: 16, textAlign: "center", fontFamily: "system-ui, sans-serif", colorScheme: "light dark",
        }}
      >
        <title>{`${t.title} · Pulse Fitness`}</title>
        <h1 style={{ fontSize: 22, margin: 0 }}>{t.title}</h1>
        <p style={{ margin: 0 }}>{t.appText}</p>
        <button type="button" onClick={() => retry()} style={{ font: "inherit", padding: "10px 18px" }}>
          {t.retry}
        </button>
      </body>
    </html>
  );
}
