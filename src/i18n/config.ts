export const LOCALES = ["en", "tr"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

/** Set by the proxy on every page request; the only way a Server Action learns the language. */
export const LOCALE_HEADER = "x-pulse-locale";

export const isLocale = (value: unknown): value is Locale => (LOCALES as readonly unknown[]).includes(value);
export const toLocale = (value: unknown): Locale => (isLocale(value) ? value : DEFAULT_LOCALE);

/** "/tr/pricing" -> tr and "/pricing". The default language has no prefix in public URLs. */
export function splitLocale(pathname: string): { locale: Locale; path: string; prefixed: boolean } {
  const [, first = "", ...rest] = pathname.split("/");
  if (!isLocale(first)) return { locale: DEFAULT_LOCALE, path: pathname, prefixed: false };
  return { locale: first, path: `/${rest.join("/")}`, prefixed: true };
}

/** Public address of an app path ("/pricing?x=1") in a language. */
export function localePath(locale: Locale, path: string): string {
  if (locale === DEFAULT_LOCALE) return path;
  return `/${locale}${path === "/" ? "" : path}`;
}

/** Login page that returns to `next` (an app path without language) afterwards. */
export const loginPath = (locale: Locale, next: string) => `${localePath(locale, "/login")}?next=${localePath(locale, next)}`;
