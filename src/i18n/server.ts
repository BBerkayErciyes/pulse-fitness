import { locale as localeParam } from "next/root-params";
import { notFound, redirect } from "next/navigation";
import { isLocale, localePath, loginPath, type Locale } from "./config";
import type { Namespace } from "./messages";
import { translator } from "./translator";

// Server Components only: root params do not exist in Server Actions and Route Handlers.

export async function getLocale(): Promise<Locale> {
  const value = await localeParam();
  if (!isLocale(value)) notFound();
  return value;
}

export const getT = async <N extends Namespace>(namespace: N) => translator(await getLocale(), namespace);

/** redirect() that stays in the language of the page. */
export async function redirectTo(path: string): Promise<never> {
  redirect(localePath(await getLocale(), path));
}

export async function redirectToLogin(next: string): Promise<never> {
  redirect(loginPath(await getLocale(), next));
}
