"use client";

import { usePathname } from "next/navigation";
import { LOCALES, localePath, splitLocale, type Locale } from "@/i18n/config";
import { useLocale, useT } from "@/i18n/provider";
import { cn } from "@/lib/utils";

// Each language is named in itself, for readers who do not know the current one.
const NAMES: Record<Locale, string> = { en: "English", tr: "Türkçe" };

const SEGMENT = "relative inline-flex h-6 min-w-7 items-center justify-center rounded-md px-1.5 text-xs font-medium uppercase";

/**
 * "EN | TR" with the current language highlighted. The other one leads to the
 * same page in that language. A plain link on purpose: the whole document
 * changes, including <html lang>.
 */
export function LanguageSwitch() {
  const t = useT("common");
  const current = useLocale();
  // The server sees the internal path (/en/pricing), the browser the public one.
  const { path } = splitLocale(usePathname());
  return (
    <div role="group" aria-label={t("language")} className="inline-flex shrink-0 items-center rounded-lg border bg-muted p-px">
      {LOCALES.map((locale) => {
        const label = (
          <>
            {locale}
            <span className="sr-only normal-case"> {NAMES[locale]}</span>
          </>
        );
        if (locale === current) {
          return (
            <span key={locale} lang={locale} aria-current="true" className={cn(SEGMENT, "bg-primary text-primary-foreground")}>
              {label}
            </span>
          );
        }
        return (
          <a
            key={locale}
            href={localePath(locale, path)}
            hrefLang={locale}
            lang={locale}
            onClick={(e) => {
              // Keep filters and page numbers. Read on click, so that pages stay static.
              e.currentTarget.search = window.location.search;
              // For e-mails. `keepalive` lets the request outlive this page.
              void fetch("/api/locale", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ locale }),
                keepalive: true,
              }).catch(() => {});
            }}
            className={cn(
              SEGMENT,
              "text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
            )}
          >
            {label}
          </a>
        );
      })}
    </div>
  );
}
