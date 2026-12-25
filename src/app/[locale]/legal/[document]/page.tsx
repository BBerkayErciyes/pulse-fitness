import { alternates } from "@/lib/site";
import { Preferences } from "@/components/preferences";
import { getT } from "@/i18n/server";
import { formatDay } from "@/i18n/format";
import { AlertTriangle } from "lucide-react";
import type { Metadata } from "next";
import { Link } from "@/i18n/link";
import { notFound } from "next/navigation";
import { BrandLogo } from "@/components/brand-logo";
import { legalContent } from "@/lib/legal/content";
import { LEGAL_DOCUMENTS, LEGAL_TEXTS_ARE_DRAFTS } from "@/lib/legal/documents";

// Known documents are prerendered; any other slug renders on request and
// hits notFound() below (dynamicParams is unsupported with cacheComponents).
export function generateStaticParams() {
  return LEGAL_DOCUMENTS.map((d) => ({ document: d.slug }));
}

export async function generateMetadata({ params }: PageProps<"/[locale]/legal/[document]">): Promise<Metadata> {
  const [t, doc] = [await getT("legal"), bySlug((await params).document)];
  return doc ? { title: t(doc.title), alternates: alternates(t.locale, `/legal/${doc.slug}`) } : {};
}

const bySlug = (slug: string) => LEGAL_DOCUMENTS.find((d) => d.slug === slug);

export default async function LegalPage({ params }: PageProps<"/[locale]/legal/[document]">) {
  const doc = bySlug((await params).document);
  if (!doc) notFound();
  const t = await getT("legal");

  return (
    <div className="flex flex-1 flex-col bg-muted/40">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <Link href="/pricing" aria-label="Pulse Fitness">
            <BrandLogo header />
          </Link>
          <div className="flex items-center gap-1">
            <Preferences />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 md:py-12">
        <article className="space-y-6 rounded-xl bg-background p-6 text-sm leading-relaxed ring-1 ring-foreground/10 md:p-10">
          <header className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">{t(doc.title)}</h1>
            <p className="text-xs text-muted-foreground">{t("version", { date: formatDay(t.locale, doc.version, { dateStyle: "long" }) })}</p>
          </header>
          {LEGAL_TEXTS_ARE_DRAFTS && (
            <p className="flex gap-2 rounded-lg bg-warning/15 p-3 text-xs">
              <AlertTriangle className="size-4 shrink-0 text-warning" />
              {t("draft")}
            </p>
          )}
          {legalContent(t.locale, doc.id)}
        </article>
        <nav aria-label={t("otherTexts")} className="mt-6 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
          {LEGAL_DOCUMENTS.filter((d) => d.id !== doc.id).map((d) => (
            <Link key={d.id} href={`/legal/${d.slug}`} className="underline-offset-4 hover:text-foreground hover:underline">
              {t(d.title)}
            </Link>
          ))}
        </nav>
      </main>
    </div>
  );
}
