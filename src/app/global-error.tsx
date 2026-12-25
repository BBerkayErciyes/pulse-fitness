"use client";

import { useEffect } from "react";

// Replaces the root layout, so it can rely on neither the stylesheet nor the fonts.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <html lang="tr">
      <body
        style={{
          minHeight: "100vh", margin: 0, display: "grid", placeContent: "center", justifyItems: "center", gap: 12,
          padding: 16, textAlign: "center", fontFamily: "system-ui, sans-serif", colorScheme: "light dark",
        }}
      >
        <title>Bir şeyler ters gitti · Pulse Fitness</title>
        <h1 style={{ fontSize: 22, margin: 0 }}>Bir şeyler ters gitti</h1>
        <p style={{ margin: 0 }}>Uygulama açılamadı. Birkaç saniye sonra tekrar dene.</p>
        <button type="button" onClick={() => retry()} style={{ font: "inherit", padding: "10px 18px" }}>
          Tekrar dene
        </button>
      </body>
    </html>
  );
}
