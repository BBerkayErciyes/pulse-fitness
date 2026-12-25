import { getT } from "@/i18n/server";
import { ClientMessages } from "@/i18n/client-messages";
import { Preferences } from "@/components/preferences";
import { LayoutDashboard, LogOut } from "lucide-react";
import { Link } from "@/i18n/link";
import { Suspense } from "react";
import { signOut } from "@/app/[locale]/dashboard/actions";
import { BrandLogo } from "@/components/brand-logo";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { getPanelUser } from "@/lib/admin/auth";
import { cn } from "@/lib/utils";
import { AdminNav } from "./admin-nav";

// Static chrome only: each page checks requireStaff()/requireAdmin() inside its
// own Suspense boundary, so the layout never blocks on the session.
export default async function AdminLayout({ children }: LayoutProps<"/[locale]/admin">) {
  const [t, common] = await Promise.all([getT("admin"), getT("common")]);
  return (
    <ClientMessages namespaces={["admin", "notices"]}>
    <div className="flex flex-1 flex-col bg-muted/40">
      <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-3">
            <Link href="/admin" aria-label={t("panel")}>
              <BrandLogo header />
            </Link>
            <Badge variant="secondary" className="hidden sm:inline-flex">
              {t("badge")}
            </Badge>
          </div>
          <div className="flex items-center gap-1">
            <Preferences />
            <Link
              href="/dashboard"
              className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-muted-foreground")}
            >
              <LayoutDashboard /> <span className="sr-only sm:not-sr-only">{common("memberPanel")}</span>
            </Link>
            <form action={signOut}>
              <Button type="submit" variant="ghost" size="sm" className="text-muted-foreground">
                <LogOut /> <span className="sr-only sm:not-sr-only">{common("signOut")}</span>
              </Button>
            </form>
          </div>
        </div>
        <div className="mx-auto max-w-7xl px-4">
          <Suspense fallback={<div className="h-8" />}>
            <NavForRole />
          </Suspense>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 md:py-8">{children}</main>
    </div>
    </ClientMessages>
  );
}

/** Hides links a front-desk user cannot open; the pages check the role themselves. */
async function NavForRole() {
  const user = await getPanelUser();
  return <AdminNav isAdmin={user !== null && user !== "signed-out" && user.role === "admin"} />;
}
