import { CalendarClock, QrCode, ReceiptText, Snowflake, UserRoundCheck } from "lucide-react";
import type { Metadata } from "next";
import { QRCodeSVG } from "qrcode.react";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/link";
import { getT } from "@/i18n/server";
import type { T } from "@/i18n/translate";
import { PAST_DUE_GRACE_DAYS } from "@/lib/access/rules";
import { FREEZE_MAX_DAYS_PER_YEAR } from "@/lib/subscriptions/freeze-rules";
import { alternates, socialMetadata } from "@/lib/site";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("site");
  return { alternates: alternates(t.locale, "/"), ...socialMetadata(t.locale, "/", t("title"), t("description")) };
}

export default async function HomePage() {
  const t = await getT("site");
  const steps = [
    { title: t("step1Title"), text: t("step1Text") },
    { title: t("step2Title"), text: t("step2Text") },
    { title: t("step3Title"), text: t("step3Text") },
  ];
  const features = [
    { icon: Snowflake, title: t("freezeTitle"), text: t("freezeText", { days: FREEZE_MAX_DAYS_PER_YEAR }) },
    { icon: CalendarClock, title: t("graceTitle"), text: t("graceText", { days: PAST_DUE_GRACE_DAYS }) },
    { icon: ReceiptText, title: t("invoicesTitle"), text: t("invoicesText") },
    { icon: UserRoundCheck, title: t("deskTitle"), text: t("deskText") },
  ];

  return (
    <div className="flex flex-1 flex-col">
      <div className="bg-gradient-to-b from-primary/10 to-background">
        <SiteHeader />
        <section className="mx-auto grid w-full max-w-5xl items-center gap-10 px-4 py-12 md:grid-cols-[1.2fr_1fr] md:py-20">
          <div className="space-y-6">
            <h1 className="text-4xl font-semibold tracking-tight text-balance md:text-5xl">{t("heroTitle")}</h1>
            <p className="max-w-md text-lg text-muted-foreground">{t("heroText")}</p>
            <div className="flex flex-wrap gap-3">
              <Link href="/pricing" className={cn(buttonVariants({ size: "lg" }), "h-12 px-6 text-base")}>
                {t("seePlans")}
              </Link>
              <Link href="/signup" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-12 px-6 text-base")}>
                {t("createAccount")}
              </Link>
            </div>
          </div>
          <PhonePreview t={t} />
        </section>
      </div>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-16 px-4 py-12 md:space-y-24 md:py-20">
        <section aria-labelledby="how">
          <h2 id="how" className="text-2xl font-semibold tracking-tight">
            {t("howTitle")}
          </h2>
          <ol className="mt-6 grid gap-6 md:grid-cols-3">
            {steps.map((step, i) => (
              <li key={step.title} className="flex gap-4 border-t pt-4">
                <span className="font-mono text-2xl font-semibold text-primary tabular-nums">{i + 1}</span>
                <div>
                  <h3 className="font-medium">{step.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="rules">
          <h2 id="rules" className="text-2xl font-semibold tracking-tight">
            {t("rulesTitle")}
          </h2>
          <ul className="mt-6 grid gap-x-10 gap-y-8 md:grid-cols-2">
            {features.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                <div>
                  <h3 className="font-medium">{title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

/** A picture of the member panel, not a working code. */
function PhonePreview({ t }: { t: T<"site"> }) {
  return (
    <div aria-hidden className="mx-auto w-full max-w-64 rounded-[2rem] border-8 border-foreground/90 bg-card p-5 shadow-xl dark:border-foreground/20">
      <p className="flex items-center gap-2 text-sm font-medium">
        <QrCode className="size-4 text-primary" /> {t("previewTitle")}
      </p>
      <div className="mt-4 rounded-xl bg-white p-3 ring-1 ring-foreground/10">
        <QRCodeSVG value="Pulse Fitness: this is a sample code" size={200} level="M" className="h-auto w-full" />
      </div>
      <p className="mt-4 text-center font-mono text-3xl font-semibold tabular-nums text-primary">27</p>
      <p className="text-center text-xs text-muted-foreground">{t("previewNote")}</p>
    </div>
  );
}
