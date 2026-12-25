import { Preferences } from "@/components/preferences";
import type { Key } from "@/i18n/translate";
import { privatePage } from "@/lib/site";
import { getT, redirectTo, redirectToLogin } from "@/i18n/server";
import { ClientMessages } from "@/i18n/client-messages";
import { eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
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
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { ProfileForm } from "./profile-form";
import { DeleteAccountForm, EmailForm, PasswordForm } from "./security-forms";

export const generateMetadata = async (): Promise<Metadata> => privatePage((await getT("profile"))("title"));

const EMAIL_CHANGE_NOTICES: Record<string, { ok: boolean; text: Key<"profile"> }> = {
  done: { ok: true, text: "emailChangeDone" },
  half: { ok: true, text: "emailChangeHalf" },
  error: { ok: false, text: "emailChangeError" },
};

async function EmailChangeNotice({ searchParams }: Pick<PageProps<"/[locale]/dashboard/profile">, "searchParams">) {
  const notice = EMAIL_CHANGE_NOTICES[String((await searchParams).email_change)];
  if (!notice) return null;
  return (
    <p role="status" className={cn("rounded-xl p-4 text-sm", notice.ok ? "bg-success/15" : "bg-destructive/10")}>
      {(await getT("profile"))(notice.text)}
    </p>
  );
}

export default async function ProfilePage({ searchParams }: PageProps<"/[locale]/dashboard/profile">) {
  const [t, common] = await Promise.all([getT("profile"), getT("common")]);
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
        <section>
          <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("intro")}</p>
        </section>
        <Suspense>
          <EmailChangeNotice searchParams={searchParams} />
        </Suspense>
        <ClientMessages namespaces={["profile", "notices"]}>
        <Card>
          <CardHeader>
            <CardTitle>{t("personal")}</CardTitle>
            <CardDescription>{t("personalHint")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Suspense fallback={<FormSkeleton label={common("loading")} />}>
              <Profile />
            </Suspense>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("emailTitle")}</CardTitle>
            <CardDescription>{t("emailHint")}</CardDescription>
          </CardHeader>
          <CardContent>
            <EmailForm />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("password")}</CardTitle>
            <CardDescription>{t("passwordHint")}</CardDescription>
          </CardHeader>
          <CardContent>
            <PasswordForm />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("deleteTitle")}</CardTitle>
            <CardDescription>
              {t("deleteHint")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DeleteAccountForm />
          </CardContent>
        </Card>
        </ClientMessages>
      </main>
    </div>
  );
}

async function Profile() {
  await connection();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return redirectToLogin("/dashboard/profile");

  // Scoped to the verified user id (Drizzle bypasses RLS).
  const [profile] = await getDb()
    .select({ firstName: users.firstName, lastName: users.lastName, phone: users.phone })
    .from(users)
    .where(eq(users.id, userId));
  if (!profile) return redirectTo("/dashboard");

  return <ProfileForm email={data.claims.email ?? null} profile={profile} />;
}

function FormSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-5" aria-busy="true" aria-label={label}>
      <div className="grid gap-5 sm:grid-cols-2">
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>
      <Skeleton className="h-16" />
      <Skeleton className="h-16" />
      <Skeleton className="ml-auto h-11 w-48" />
    </div>
  );
}
