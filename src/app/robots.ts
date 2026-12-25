import type { MetadataRoute } from "next";
import { LOCALES, localePath } from "@/i18n/config";
import { siteUrl } from "@/lib/site";

// Member/staff areas and machine endpoints have nothing to index.
const PRIVATE_PAGES = ["/admin", "/dashboard", "/reset-password", "/simulator"];

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/auth/", ...LOCALES.flatMap((l) => PRIVATE_PAGES.map((p) => localePath(l, p)))],
    },
    sitemap: new URL("/sitemap.xml", base).toString(),
    host: base.origin,
  };
}
