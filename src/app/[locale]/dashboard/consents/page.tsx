import { privatePage } from "@/lib/site";
import { getLocale, getT, redirectToLogin } from "@/i18n/server";
import { localePath } from "@/i18n/config";
import { ClientMessages } from "@/i18n/client-messages";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getMissingConsents } from "@/lib/legal/consents";
import { safeNextPath } from "@/lib/safe-next";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ConsentForm } from "./consent-form";

export const generateMetadata = async (): Promise<Metadata> => privatePage((await getT("member"))("consentsTitle"));

export default async function ConsentsPage({ searchParams }: PageProps<"/[locale]/dashboard/consents">) {
  const t = await getT("member");
  return (
    <AuthShell subtitle={t("consentsSubtitle")}>
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{t("consentsTitle")}</CardTitle>
          <CardDescription>
            {t("consentsText")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<Skeleton className="h-40 w-full" />}>
            <MissingConsents searchParams={searchParams} />
          </Suspense>
        </CardContent>
      </Card>
    </AuthShell>
  );
}

async function MissingConsents({ searchParams }: Pick<PageProps<"/[locale]/dashboard/consents">, "searchParams">) {
  await connection();
  const next = safeNextPath((await searchParams).next, localePath(await getLocale(), "/dashboard"));
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return redirectToLogin("/dashboard/consents");

  const missing = await getMissingConsents(userId);
  if (missing.length === 0) redirect(next);
  return (
    <ClientMessages namespaces={["member", "notices", "legal"]}>
      <ConsentForm documentIds={missing.map((d) => d.id)} next={next} />
    </ClientMessages>
  );
}
