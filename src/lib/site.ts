import type { Metadata } from "next";
import { DEFAULT_LOCALE, LOCALES, localePath, type Locale } from "@/i18n/config";
import { translator } from "@/i18n/translator";

// Brand and canonical origin, shared by metadata, the OG image, robots.txt and
// the sitemap.
export const SITE = { name: "Pulse Fitness", themeColor: "#e8452c" } as const;

const OG_LOCALES: Record<Locale, string> = { en: "en_GB", tr: "tr_TR" };

/**
 * Canonical public origin (no trailing slash). APP_URL is read when metadata
 * is generated; set it in production so OG/canonical URLs are absolute and correct.
 */
export function siteUrl(): URL {
  return new URL(process.env.APP_URL || "http://localhost:3000");
}

/** The same page in every language, for hreflang. */
export const languageUrls = (path: string): Record<string, string> => ({
  ...Object.fromEntries(LOCALES.map((l) => [l, localePath(l, path)])),
  "x-default": localePath(DEFAULT_LOCALE, path),
});

export const alternates = (locale: Locale, path: string): Metadata["alternates"] => ({
  canonical: localePath(locale, path),
  languages: languageUrls(path),
});

/**
 * Complete on purpose: a page-level `openGraph` replaces the layout's object
 * instead of merging with it, and without `images` it drops the file-based
 * image (app/[locale]/opengraph-image.tsx) too.
 */
export function socialMetadata(locale: Locale, path: string, title: string, description: string): Pick<Metadata, "openGraph" | "twitter"> {
  const t = translator(locale, "site");
  return {
    openGraph: {
      type: "website",
      siteName: SITE.name,
      locale: OG_LOCALES[locale],
      alternateLocale: LOCALES.filter((l) => l !== locale).map((l) => OG_LOCALES[l]),
      images: [{ url: localePath(locale, "/opengraph-image"), width: 1200, height: 630, alt: `${SITE.name}: ${t("tagline")}` }],
      title,
      description,
      url: localePath(locale, path),
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

/** Pages behind a login or without content of their own. */
export const privatePage = (title: string): Metadata => ({ title, robots: { index: false, follow: false } });
