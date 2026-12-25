import type { Locale } from "../config";
import type { Message } from "../translate";
import { en } from "./en";
import { tr } from "./tr";

/** English defines the keys; the compiler rejects another language that misses one. */
export type Messages = { [N in keyof typeof en]: Record<keyof (typeof en)[N], Message> };
export type Namespace = keyof Messages;
export const MESSAGES: Record<Locale, Messages> = { en, tr };
