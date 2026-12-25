import { alternates } from "@/lib/site";
import { getT } from "@/i18n/server";
import { localePath } from "@/i18n/config";
import { ClientMessages } from "@/i18n/client-messages";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { DemoAccounts } from "@/components/demo-accounts";
import { safeNextPath } from "@/lib/safe-next";
import { LoginForm } from "./login-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("auth");
  return { title: t("loginTitle"), description: t("loginDescription"), alternates: alternates(t.locale, "/login") };
}

async function LoginFormWithRedirect({ searchParams }: Pick<PageProps<"/[locale]/login">, "searchParams">) {
  const { next, error, deleted } = await searchParams;
  const t = await getT("auth");
  return (
    <>
      {deleted === "1" && (
        <p role="status" className="rounded-xl bg-muted p-4 text-center text-sm">
          {t("accountDeleted")}
        </p>
      )}
      <LoginForm next={safeNextPath(next, localePath(t.locale, "/dashboard"))} linkInvalid={error === "link_invalid"} />
    </>
  );
}

export default async function LoginPage({ searchParams }: PageProps<"/[locale]/login">) {
  const t = await getT("auth");
  return (
    <AuthShell subtitle={t("loginSubtitle")}>
      {/* searchParams is request data, so it resolves behind a boundary. */}
      {/* The fallback takes no input: it is replaced, and typed text would be lost. */}
      <ClientMessages namespaces={["auth"]}>
        <Suspense fallback={<fieldset disabled><LoginForm next="/dashboard" /></fieldset>}>
          <LoginFormWithRedirect searchParams={searchParams} />
        </Suspense>
      </ClientMessages>
      <DemoAccounts />
    </AuthShell>
  );
}
