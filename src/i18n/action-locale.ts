import { headers } from "next/headers";
import { LOCALE_HEADER, toLocale } from "./config";

/** The language of the page a Server Action was called from. */
export const getActionLocale = async () => toLocale((await headers()).get(LOCALE_HEADER));
