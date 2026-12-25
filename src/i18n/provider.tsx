"use client";

import { createContext, use, useMemo, type ReactNode } from "react";
import type { Locale } from "./config";
import type { Messages, Namespace } from "./messages";
import { createT, type Notice } from "./translate";

const I18nContext = createContext<{ locale: Locale; messages: Partial<Messages> } | null>(null);

/** Nested providers add to the outer ones, so each area sends only the texts its client components use. */
export function I18nProvider({ locale, messages, children }: { locale: Locale; messages: Partial<Messages>; children: ReactNode }) {
  const outer = use(I18nContext);
  const value = useMemo(() => ({ locale, messages: { ...outer?.messages, ...messages } }), [outer, locale, messages]);
  return <I18nContext value={value}>{children}</I18nContext>;
}

function useI18n() {
  const value = use(I18nContext);
  if (!value) throw new Error("I18nProvider is missing");
  return value;
}

export const useLocale = () => useI18n().locale;

export function useT<N extends Namespace>(namespace: N) {
  const { locale, messages } = useI18n();
  const table = messages[namespace];
  if (!table) throw new Error(`Messages "${namespace}" were not sent to the client; add them to the nearest ClientMessages`);
  return useMemo(() => createT<N>(locale, table as Messages[N]), [locale, table]);
}

export function useNotice() {
  const t = useT("notices");
  return (n: Notice) => t(n.key, n.vars);
}
