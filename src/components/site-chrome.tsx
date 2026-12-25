import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import { isDemoMode } from "@/lib/demo";
import { LEGAL_DOCUMENTS } from "@/lib/legal/documents";
import { cn } from "@/lib/utils";

/** Header of the public pages. The panel link leads signed-out visitors to the login page. */
export function SiteHeader() {
  return (
    <header className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-2 px-4">
      <Link href="/" aria-label="Pulse Fitness ana sayfa">
        <BrandLogo />
      </Link>
      <nav aria-label="Ana menü" className="flex items-center gap-1">
        <ThemeToggle />
        <Link href="/pricing" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "hidden sm:inline-flex")}>
          Paketler
        </Link>
        <Link href="/dashboard" className={buttonVariants({ variant: "outline", size: "sm" })}>
          Üye paneli
        </Link>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-start sm:justify-between">
        <p>Pulse Fitness, örnek bir spor salonu uygulamasıdır. Gerçek bir işletme değildir.</p>
        <nav aria-label="Alt menü" className="flex flex-col gap-2 sm:items-end">
          {isDemoMode() && (
            <Link href="/simulator" className="underline-offset-4 hover:text-foreground hover:underline">
              Turnike simülatörü
            </Link>
          )}
          {LEGAL_DOCUMENTS.map((d) => (
            <Link key={d.id} href={`/legal/${d.id}`} className="underline-offset-4 hover:text-foreground hover:underline">
              {d.title}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}

/** Read when the page is prerendered, so DEMO_MODE must be set at build time. */
export function DemoNotice() {
  if (!isDemoMode()) return null;
  return (
    <p className="bg-foreground px-4 py-1.5 text-center text-xs text-background">
      Demo ortamı: kişiler uydurma, ödemeler sahtedir.
    </p>
  );
}
