import { Fragment, createElement, type ReactNode } from "react";
import type { Locale } from "./config";
import type { Messages, Namespace } from "./messages";

/** A text with {placeholders}; with `one` and `other` where the count changes the wording. */
export type Message = string | { one: string; other: string };
export type Vars = Record<string, string | number>;

export type Key<N extends Namespace> = keyof Messages[N] & string;

/** A text chosen on the server and translated where it is shown. */
export interface Notice {
  key: Key<"notices">;
  vars?: Vars;
}
export const notice = (key: Notice["key"], vars?: Vars): Notice => (vars ? { key, vars } : { key });

const PLACEHOLDER = /\{(\w+)\}/g;

function template(locale: Locale, message: Message, vars: Record<string, unknown>): string {
  if (typeof message === "string") return message;
  return new Intl.PluralRules(locale).select(Number(vars.count)) === "one" ? message.one : message.other;
}

export function createT<N extends Namespace>(locale: Locale, messages: Messages[N]) {
  const table = messages as Record<string, Message>;
  const t = (key: Key<N>, vars: Vars = {}): string =>
    template(locale, table[key]!, vars).replace(PLACEHOLDER, (whole, name: string) => String(vars[name] ?? whole));

  /** Like t(), but placeholders may be elements, so each language keeps its own word order. */
  t.rich = (key: Key<N>, vars: Record<string, ReactNode>): ReactNode =>
    template(locale, table[key]!, vars)
      .split(PLACEHOLDER)
      .map((part, i) => createElement(Fragment, { key: i }, i % 2 ? vars[part] : part));

  /** For keys that come from the database or an API. */
  t.find = (key: string | null | undefined): string | undefined =>
    key && Object.hasOwn(table, key) ? t(key as Key<N>) : undefined;

  t.locale = locale;
  return t;
}
export type T<N extends Namespace> = ReturnType<typeof createT<N>>;
