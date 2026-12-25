import { Suspense } from "react";
import { LanguageSwitch } from "./language-switch";
import { ThemeToggle } from "./theme-toggle";

/** Language and theme, for page headers. */
export function Preferences() {
  return (
    <>
      {/* The path is not known yet when a page with a dynamic segment is prerendered. */}
      <Suspense>
        <LanguageSwitch />
      </Suspense>
      <ThemeToggle />
    </>
  );
}
