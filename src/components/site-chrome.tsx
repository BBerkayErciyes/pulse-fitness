import { BrandLogo } from "@/components/brand-logo";
import { Preferences } from "@/components/preferences";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/link";
import { getT } from "@/i18n/server";
import { isDemoMode } from "@/lib/demo";
import { LEGAL_DOCUMENTS } from "@/lib/legal/documents";
import { cn } from "@/lib/utils";

/** Header of the public pages. The panel link leads signed-out visitors to the login page. */
export async function SiteHeader() {
  const [t, common] = await Promise.all([getT("site"), getT("common")]);
  return (
    <header className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-2 px-4">
      <Link href="/" aria-label={t("homeLink")}>
        <BrandLogo header />
      </Link>
      <nav aria-label={t("mainMenu")} className="flex items-center gap-0.5 sm:gap-1">
        <Preferences />
        <Link href="/pricing" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "hidden sm:inline-flex")}>
          {t("plans")}
        </Link>
        <Link href="/dashboard" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "max-sm:px-2")}>
          {common("memberPanel")}
        </Link>
      </nav>
    </header>
  );
}

export async function SiteFooter() {
  const [t, legal, demo, common] = await Promise.all([getT("site"), getT("legal"), getT("demo"), getT("common")]);
  const links = [
    { href: "/pricing", label: t("plans") },
    { href: "/dashboard", label: common("memberPanel") },
    ...(isDemoMode() ? [{ href: "/simulator", label: demo("simulator") }] : []),
    ...LEGAL_DOCUMENTS.map((d) => ({ href: `/legal/${d.slug}`, label: legal(d.title) })),
  ];
  return (
    <footer className="border-t">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-start sm:justify-between">
        <p>{t("disclaimer")}</p>
        <nav aria-label={t("footerMenu")} className="flex flex-col gap-2 sm:items-end">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="underline-offset-4 hover:text-foreground hover:underline">
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}

/** Read when the page is prerendered, so DEMO_MODE must be set at build time. */
export async function DemoNotice() {
  if (!isDemoMode()) return null;
  const t = await getT("common");
  return <p className="bg-foreground px-4 py-1.5 text-center text-xs text-background">{t("demoNotice")}</p>;
}
