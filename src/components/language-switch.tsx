"use client";

import { Languages } from "lucide-react";
import { usePathname } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { localePath, splitLocale, type Locale } from "@/i18n/config";
import { useLocale, useT } from "@/i18n/provider";
import { cn } from "@/lib/utils";

// Each language is named in itself, for readers who do not know the current one.
const OTHER: Record<Locale, { locale: Locale; name: string }> = {
  en: { locale: "tr", name: "Türkçe" },
  tr: { locale: "en", name: "English" },
};

/**
 * Leads to the same page in the other language. A plain link on purpose: the
 * whole document changes, including <html lang>.
 */
export function LanguageSwitch() {
  const t = useT("common");
  const other = OTHER[useLocale()];
  // The server sees the internal path (/en/pricing), the browser the public one.
  const { path } = splitLocale(usePathname());
  return (
    <a
      href={localePath(other.locale, path)}
      hrefLang={other.locale}
      lang={other.locale}
      aria-label={other.name}
      title={t("language")}
      onClick={(e) => {
        // Keep filters and page numbers. Read on click, so that pages stay static.
        e.currentTarget.search = window.location.search;
        // For e-mails. `keepalive` lets the request outlive this page.
        void fetch("/api/locale", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ locale: other.locale }),
          keepalive: true,
        }).catch(() => {});
      }}
      className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-muted-foreground")}
    >
      <Languages aria-hidden className="hidden sm:block" />
      <span className="uppercase sm:hidden">{other.locale}</span>
      <span className="hidden sm:inline">{other.name}</span>
    </a>
  );
}
