import { eq } from "drizzle-orm";
import { ArrowLeft, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { getStripe } from "@/lib/stripe";
import { formatMoney } from "@/lib/subscriptions/dashboard";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Faturalarım", robots: { index: false, follow: false } };

const STATUS: Record<string, string> = { paid: "Ödendi", open: "Ödeme bekliyor", void: "Geçersiz", uncollectible: "Tahsil edilemedi" };
const formatDate = (seconds: number) =>
  new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeZone: "Europe/Istanbul" }).format(seconds * 1000);

export default function InvoicesPage() {
  return (
    <div className="flex flex-1 flex-col bg-muted/40">
      <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <BrandLogo />
          <Link href="/dashboard" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-muted-foreground")}>
            <ArrowLeft /> Panele dön
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 px-4 py-6 md:py-10">
        <h1 className="text-2xl font-semibold tracking-tight">Faturalarım</h1>
        <Card>
          <CardHeader>
            <CardTitle>Son faturalar</CardTitle>
            <CardDescription>Üyeliğin sona erse de burada kalır</CardDescription>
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
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) redirect("/login?next=/dashboard/invoices");

  // The customer id comes from our own row for the verified user.
  const [profile] = await getDb().select({ customer: users.stripeCustomerId }).from(users).where(eq(users.id, userId));
  const invoices = profile?.customer ? await loadInvoices(profile.customer) : [];
  if (!invoices) return <p className="text-sm text-destructive">Faturalar şu an yüklenemedi. Biraz sonra tekrar dene.</p>;
  if (invoices.length === 0) return <p className="text-sm text-muted-foreground">Henüz bir faturan yok.</p>;

  return (
    <ul className="divide-y divide-border">
      {invoices.map((i) => (
        <li key={i.id} className="flex items-center justify-between gap-4 py-3 text-sm">
          <div>
            <p className="font-medium">{formatMoney(i.total, i.currency)}</p>
            <p className="text-xs text-muted-foreground">
              {formatDate(i.created)} · {STATUS[i.status ?? ""] ?? i.status}
            </p>
          </div>
          {i.hosted_invoice_url && (
            <a
              href={i.hosted_invoice_url}
              target="_blank"
              rel="noreferrer"
              aria-label={`${formatDate(i.created)} tarihli faturayı aç`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <ExternalLink /> Aç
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
