import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { localePath, splitLocale, type Locale } from "@/i18n/config";
import { formatDateTime, formatLongDate, formatMoney } from "@/i18n/format";
import { MESSAGES } from "@/i18n/messages";
import type { Message } from "@/i18n/translate";
import { translator } from "@/i18n/translator";

/** { "auth.login": message } */
const flat = (locale: Locale) =>
  new Map(
    Object.entries(MESSAGES[locale]).flatMap(([namespace, texts]) =>
      Object.entries(texts as Record<string, Message>).map(([key, text]) => [`${namespace}.${key}`, text] as const),
    ),
  );
const texts = (message: Message) => (typeof message === "string" ? [message] : Object.values(message));
const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!))].sort();
const [en, tr] = [flat("en"), flat("tr")];

const sources = readdirSync("src", { recursive: true, encoding: "utf8" })
  .map((f) => `src/${f.replaceAll("\\", "/")}`)
  .filter((f) => /\.tsx?$/.test(f))
  .map((file) => ({ file, code: readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, "") }));

describe("messages", () => {
  it("have the same keys in both languages", () => {
    const missingIn = (other: typeof en, from: typeof en) => [...from.keys()].filter((key) => !other.has(key));
    expect({ en: missingIn(en, tr), tr: missingIn(tr, en) }).toEqual({ en: [], tr: [] });
  });

  it("are never empty", () => {
    const empty = [...en, ...tr].filter(([, m]) => texts(m).some((t) => !t.trim())).map(([key]) => key);
    expect(empty).toEqual([]);
  });

  it("use the same placeholders in both languages", () => {
    const different = [...en.keys()].filter((key) => {
      const all = [...texts(en.get(key)!), ...texts(tr.get(key) ?? "")].map((t) => placeholders(t).join());
      return new Set(all).size > 1;
    });
    expect(different).toEqual([]);
  });

  it("are the only place for Turkish text", () => {
    // The switch names each language in itself; legal texts are whole documents.
    const allowed = /^src\/(i18n\/messages\/|lib\/legal\/content\.tsx$|components\/language-switch\.tsx$)/;
    const found = sources.filter(({ file, code }) => !allowed.test(file) && /[çğıöşüÇĞİÖŞÜ]/.test(code)).map((s) => s.file);
    expect(found).toEqual([]);
  });

  it("are all used", () => {
    // Keys chosen at run time: API and database codes, invoice states, intervals.
    const dynamic = /^(accessReasons|adminReasons|gate|status|csv)\.|^notices\.entry_|^member\.invoice_|^plans\.(day|week|month|year)$/;
    const code = sources.filter((s) => !s.file.startsWith("src/i18n/messages/")).map((s) => s.code).join("\n");
    const quoted = new Set([...code.matchAll(/["'`](\w+)["'`]/g)].map((m) => m[1]!));
    // global-error.tsx reads its texts as properties.
    for (const m of code.matchAll(/\bt\.(\w+)/g)) quoted.add(m[1]!);
    for (const m of code.matchAll(/\b(\w+):\s/g)) quoted.add(m[1]!);
    expect([...en.keys()].filter((key) => !dynamic.test(key) && !quoted.has(key.split(".")[1]!))).toEqual([]);
  });
});

describe("translator", () => {
  it("fills placeholders and picks the plural form", () => {
    const t = translator("en", "common");
    expect([t("days", { count: 1 }), t("days", { count: 12 })]).toEqual(["1 day", "12 days"]);
    expect(translator("tr", "common")("days", { count: 12 })).toBe("12 gün");
  });

  it("finds keys from outside, but not object internals", () => {
    const t = translator("en", "accessReasons");
    expect(t.find("token_expired")).toBe("The QR code had expired.");
    expect([t.find("constructor"), t.find("nope"), t.find(null)]).toEqual([undefined, undefined, undefined]);
  });
});

describe("addresses", () => {
  it.each([
    ["/", "en", "/", false],
    ["/pricing", "en", "/pricing", false],
    ["/en/pricing", "en", "/pricing", true],
    ["/tr", "tr", "/", true],
    ["/tr/admin/members/1", "tr", "/admin/members/1", true],
    ["/trainers", "en", "/trainers", false],
  ])("splits %s", (pathname, locale, path, prefixed) => expect(splitLocale(pathname)).toEqual({ locale, path, prefixed }));

  it("prefixes only Turkish", () => {
    expect([localePath("en", "/pricing"), localePath("tr", "/pricing"), localePath("tr", "/")]).toEqual(["/pricing", "/tr/pricing", "/tr"]);
  });
});

describe("formats", () => {
  // 22:30 UTC is already the next day in Istanbul.
  const date = new Date("2026-12-24T22:30:05Z");
  it("keeps Istanbul time in both languages", () => {
    expect([formatLongDate("en", date), formatLongDate("tr", date)]).toEqual(["25 December 2026", "25 Aralık 2026"]);
    expect(formatDateTime("en", date)).toContain("01:30:05");
  });
  it("keeps lira in both languages", () => {
    expect([formatMoney("en", 899900, "try"), formatMoney("tr", 899900, "try")]).toEqual(["₺8,999.00", "₺8.999,00"]);
  });
});
