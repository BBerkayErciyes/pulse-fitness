import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { isDemoMode } from "@/lib/demo";
import { Simulator } from "./simulator";

export const metadata: Metadata = { title: "Turnike simülatörü", robots: { index: false, follow: false } };

export default function SimulatorPage() {
  return (
    <Suspense>
      <DemoOnly />
    </Suspense>
  );
}

async function DemoOnly() {
  // Decided per request, not baked into the build.
  await connection();
  if (!isDemoMode()) notFound();

  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-8 px-4 py-8 md:py-12">
        <div className="max-w-2xl space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">Turnike simülatörü</h1>
          <p className="text-muted-foreground">
            Turnike donanımı olmadan giriş kurallarını dener. Kod, gerçek cihazların kullandığı uç noktaya gider ve her
            deneme geçiş kaydına yazılır. Üye paneli geçersiz üyeliğe kod vermez; burada verilir ki turnikenin kendi
            kontrolü görülsün.
          </p>
        </div>
        <Simulator />
      </main>
      <SiteFooter />
    </div>
  );
}
