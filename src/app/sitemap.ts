import type { MetadataRoute } from "next";
import { LOCALES, localePath } from "@/i18n/config";
import { LEGAL_DOCUMENTS } from "@/lib/legal/documents";
import { languageUrls, siteUrl } from "@/lib/site";

// Only public pages.
const PAGES: { path: string; changeFrequency: "monthly" | "yearly"; priority: number }[] = [
  { path: "/", changeFrequency: "monthly", priority: 1 },
  { path: "/pricing", changeFrequency: "monthly", priority: 0.9 },
  { path: "/signup", changeFrequency: "yearly", priority: 0.8 },
  { path: "/login", changeFrequency: "yearly", priority: 0.5 },
  ...LEGAL_DOCUMENTS.map((d) => ({ path: `/legal/${d.slug}`, changeFrequency: "yearly" as const, priority: 0.3 })),
];

export default function sitemap(): MetadataRoute.Sitemap {
  const absolute = (path: string) => new URL(path, siteUrl()).toString();
  return PAGES.flatMap(({ path, ...rest }) => {
    const languages = Object.fromEntries(Object.entries(languageUrls(path)).map(([l, p]) => [l, absolute(p)]));
    return LOCALES.map((l) => ({ url: absolute(localePath(l, path)), alternates: { languages }, ...rest }));
  });
}
