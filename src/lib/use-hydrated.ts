"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * False until React has attached its event handlers. Forms that are handled in
 * the browser keep their submit button disabled until then: an earlier click
 * would make the browser submit the form itself, with the fields in the URL.
 */
export const useHydrated = () => useSyncExternalStore(subscribe, () => true, () => false);
