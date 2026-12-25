import { Preferences } from "@/components/preferences";
import { privatePage } from "@/lib/site";
import { getT, redirectToLogin } from "@/i18n/server";
import { formatLongDate, formatMoney } from "@/i18n/format";
import { eq } from "drizzle-orm";
import { ArrowLeft, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import { Link } from "@/i18n/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { getStripe } from "@/lib/stripe";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const generateMetadata = async (): Promise<Metadata> => privatePage((await getT("member"))("invoices"));

export default async function InvoicesPage() {
  const [t, common] = await Promise.all([getT("member"), getT("common")]);
  return (
    <div className="flex flex-1 flex-col bg-muted/40">
      <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <BrandLogo header />
          <div className="flex items-center gap-1">
            <Preferences />
            <Link href="/dashboard" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-muted-foreground")}>
              <ArrowLeft className="hidden sm:block" /> {common("backToPanel")}
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 px-4 py-6 md:py-10">
        <h1 className="text-2xl font-semibold tracking-tight">{t("invoices")}</h1>
        <Card>
          <CardHeader>
            <CardTitle>{t("invoicesRecent")}</CardTitle>
            <CardDescription>{t("invoicesHint")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Suspense fallback={<Skeleton className="h-32 w-full" />}>
              <Invoices />
            </Suspense>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

async function Invoices() {
  await connection();
  const t = await getT("member");
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return redirectToLogin("/dashboard/invoices");

  // The customer id comes from our own row for the verified user.
  const [profile] = await getDb().select({ customer: users.stripeCustomerId }).from(users).where(eq(users.id, userId));
  const invoices = profile?.customer ? await loadInvoices(profile.customer) : [];
  if (!invoices) return <p className="text-sm text-destructive">{t("invoicesFailed")}</p>;
  if (invoices.length === 0) return <p className="text-sm text-muted-foreground">{t("noInvoices")}</p>;

  return (
    <ul className="divide-y divide-border">
      {invoices.map((i) => (
        <li key={i.id} className="flex items-center justify-between gap-4 py-3 text-sm">
          <div>
            <p className="font-medium">{formatMoney(t.locale, i.total, i.currency)}</p>
            <p className="text-xs text-muted-foreground">
              {formatLongDate(t.locale, i.created * 1000)} · {t.find(`invoice_${i.status}`) ?? i.status}
            </p>
          </div>
          {i.hosted_invoice_url && (
            <a
              href={i.hosted_invoice_url}
              target="_blank"
              rel="noreferrer"
              aria-label={t("openInvoice", { date: formatLongDate(t.locale, i.created * 1000) })}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <ExternalLink /> {t("open")}
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

async function loadInvoices(customer: string) {
  try {
    const page = await getStripe().invoices.list({ customer, limit: 24 });
    // A freeze produces invoices of 0; they carry no information for the member.
    return page.data.filter((i) => i.total !== 0 && i.status !== "draft");
  } catch (err) {
    console.error("[invoices] could not load:", err instanceof Error ? err.message : err);
    return null;
  }
}
