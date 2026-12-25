import type { Locale } from "./config";
import { MESSAGES, type Namespace } from "./messages";
import { createT } from "./translate";

/** For code outside the page tree: e-mails, exports, gate answers. Holds every language, so server only. */
export const translator = <N extends Namespace>(locale: Locale, namespace: N) => createT<N>(locale, MESSAGES[locale][namespace]);
