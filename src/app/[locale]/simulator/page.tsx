import { privatePage } from "@/lib/site";
import { getT } from "@/i18n/server";
import { ClientMessages } from "@/i18n/client-messages";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { isDemoMode } from "@/lib/demo";
import { Simulator } from "./simulator";

export const generateMetadata = async (): Promise<Metadata> => privatePage((await getT("demo"))("simulator"));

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
  const t = await getT("demo");

  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-8 px-4 py-8 md:py-12">
        <div className="max-w-2xl space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">{t("simulator")}</h1>
          <p className="text-muted-foreground">
            {t("intro")}
          </p>
        </div>
        <ClientMessages namespaces={["demo"]}>
          <Simulator />
        </ClientMessages>
      </main>
      <SiteFooter />
    </div>
  );
}
