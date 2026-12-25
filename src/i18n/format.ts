import type { Locale } from "./config";

// The gym is in Istanbul and charges in lira, whatever language the page is in.
export const TIME_ZONE = "Europe/Istanbul";
const TAGS: Record<Locale, string> = { en: "en-GB", tr: "tr-TR" };

type DateInput = Date | number;
const dateFormat = (options: Intl.DateTimeFormatOptions) => (locale: Locale, date: DateInput) =>
  new Intl.DateTimeFormat(TAGS[locale], { timeZone: TIME_ZONE, ...options }).format(date);

/** 25 December 2026 */
export const formatLongDate = dateFormat({ dateStyle: "long" });
/** 25 Dec 2026 */
export const formatDate = dateFormat({ day: "numeric", month: "short", year: "numeric" });
export const formatDateTime = dateFormat({
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit",
});
export const formatVisitTime = dateFormat({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** For calendar days ("2026-12-25"), which have no time zone. Noon UTC keeps the day stable. */
export const formatDay = (locale: Locale, day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(TAGS[locale], { ...options, timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

export const formatNumber = (locale: Locale, value: number, options?: Intl.NumberFormatOptions) =>
  new Intl.NumberFormat(TAGS[locale], options).format(value);

export const formatMoney = (locale: Locale, minorUnits: number, currency: string) =>
  new Intl.NumberFormat(TAGS[locale], {
    style: "currency", currency: currency.toUpperCase(), currencyDisplay: "narrowSymbol",
  }).format(minorUnits / 100);
