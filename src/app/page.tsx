import { CalendarClock, QrCode, ReceiptText, Snowflake, UserRoundCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { buttonVariants } from "@/components/ui/button";
import { PAST_DUE_GRACE_DAYS } from "@/lib/access/rules";
import { FREEZE_MAX_DAYS_PER_YEAR } from "@/lib/subscriptions/freeze-rules";
import { BASE_OPEN_GRAPH, SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: { ...BASE_OPEN_GRAPH, title: SITE.title, description: SITE.description, url: "/" },
};

const STEPS = [
  { title: "Paketini seç", text: "Aylık ya da yıllık. Ödemeyi kartınla çevrimiçi yaparsın." },
  { title: "QR kodunu aç", text: "Üye panelindeki kod 30 saniye geçerlidir ve bir kez kullanılır." },
  { title: "Turnikeden geç", text: "Kodu okut, kapı açılsın. Kart taşımana gerek yok." },
];

const FEATURES = [
  {
    icon: Snowflake,
    title: "Ara verirken üyeliğin beklesin",
    text: `Yıllık üyeliğini 12 ay içinde toplam ${FREEZE_MAX_DAYS_PER_YEAR} güne kadar dondur. Yenileme tarihin, dondurduğun gün kadar ileri gider.`,
  },
  {
    icon: CalendarClock,
    title: "Kartın geri çevrilirse kapı kapanmaz",
    text: `Ödeme alınamazsa ${PAST_DUE_GRACE_DAYS} gün daha girebilirsin. Bu sürede kartını panelden güncellersin.`,
  },
  {
    icon: ReceiptText,
    title: "Faturaların elinin altında",
    text: "Tüm ödemelerini panelden görür, faturalarını indirirsin. Üyeliğin bitse de erişimin sürer.",
  },
  {
    icon: UserRoundCheck,
    title: "Telefonun yanında değilse",
    text: "Resepsiyon üyeliğini kontrol edip girişini elle kaydeder.",
  },
];

export default function HomePage() {
  return (
    <div className="flex flex-1 flex-col">
      <div className="bg-gradient-to-b from-primary/10 to-background">
        <SiteHeader />
        <section className="mx-auto grid w-full max-w-5xl items-center gap-10 px-4 py-12 md:grid-cols-[1.2fr_1fr] md:py-20">
          <div className="space-y-6">
            <h1 className="text-4xl font-semibold tracking-tight text-balance md:text-5xl">
              Telefonunla gir, hemen antrenmana başla
            </h1>
            <p className="max-w-md text-lg text-muted-foreground">
              Üyeliğini çevrimiçi başlat, turnikeden QR kodunla geç. Dondurma, iptal ve faturalar üye panelinde.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/pricing" className={cn(buttonVariants({ size: "lg" }), "h-12 px-6 text-base")}>
                Paketleri incele
              </Link>
              <Link href="/signup" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-12 px-6 text-base")}>
                Hesap oluştur
              </Link>
            </div>
          </div>
          <PhonePreview />
        </section>
      </div>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-16 px-4 py-12 md:space-y-24 md:py-20">
        <section aria-labelledby="nasil">
          <h2 id="nasil" className="text-2xl font-semibold tracking-tight">
            Nasıl çalışır?
          </h2>
          <ol className="mt-6 grid gap-6 md:grid-cols-3">
            {STEPS.map((step, i) => (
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

        <section aria-labelledby="kurallar">
          <h2 id="kurallar" className="text-2xl font-semibold tracking-tight">
            Üyelik senin planına uyar
          </h2>
          <ul className="mt-6 grid gap-x-10 gap-y-8 md:grid-cols-2">
            {FEATURES.map(({ icon: Icon, title, text }) => (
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
function PhonePreview() {
  return (
    <div aria-hidden className="mx-auto w-full max-w-64 rounded-[2rem] border-8 border-foreground/90 bg-card p-5 shadow-xl dark:border-foreground/20">
      <p className="flex items-center gap-2 text-sm font-medium">
        <QrCode className="size-4 text-primary" /> Salona giriş
      </p>
      <div className="mt-4 rounded-xl bg-white p-3 ring-1 ring-foreground/10">
        <QRCodeSVG value="Pulse Fitness: bu bir ornek koddur" size={200} level="M" className="h-auto w-full" />
      </div>
      <p className="mt-4 text-center font-mono text-3xl font-semibold tabular-nums text-primary">27</p>
      <p className="text-center text-xs text-muted-foreground">saniye geçerli · tek kullanımlık</p>
    </div>
  );
}
