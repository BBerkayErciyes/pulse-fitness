import type { ReactNode } from "react";
import { BrandLogo } from "@/components/brand-logo";

/** Full-page message for 404 and errors. */
export function StatusPage({ code, title, text, children }: { code?: string; title: string; text: string; children: ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-16 text-center">
      <BrandLogo />
      <div className="max-w-sm space-y-2">
        {code && <p className="font-mono text-sm text-muted-foreground">{code}</p>}
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{text}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">{children}</div>
    </main>
  );
}
