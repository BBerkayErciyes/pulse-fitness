import type { ReactNode } from "react";
import { MESSAGES, type Messages, type Namespace } from "./messages";
import { I18nProvider } from "./provider";
import { getLocale } from "./server";

/** Makes these namespaces available to useT() below. */
export async function ClientMessages({ namespaces, children }: { namespaces: Namespace[]; children: ReactNode }) {
  const locale = await getLocale();
  const messages = Object.fromEntries(namespaces.map((n) => [n, MESSAGES[locale][n]])) as Partial<Messages>;
  return <I18nProvider locale={locale} messages={messages}>{children}</I18nProvider>;
}
