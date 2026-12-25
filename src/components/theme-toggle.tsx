"use client";

import { useT } from "@/i18n/provider";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { THEME_KEY } from "./theme-script";

/**
 * Both icons are rendered and CSS shows the right one, so the server does not
 * need to know the theme.
 */
export function ThemeToggle() {
  const t = useT("common");
  function toggle() {
    const root = document.documentElement;
    const dark = !root.classList.contains("dark");
    root.classList.toggle("dark", dark);
    root.style.colorScheme = dark ? "dark" : "light";
    try {
      localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
    } catch {
      // Storage is blocked: the choice lasts until the page is closed.
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      onClick={toggle}
      aria-label={t("themeToggle")}
      className="text-muted-foreground"
    >
      <Moon className="dark:hidden" />
      <Sun className="hidden dark:block" />
    </Button>
  );
}
