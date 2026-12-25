import { privatePage } from "@/lib/site";
import { getT } from "@/i18n/server";
import { ClientMessages } from "@/i18n/client-messages";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { ForgotPasswordForm } from "./forgot-password-form";

export const generateMetadata = async (): Promise<Metadata> => privatePage((await getT("auth"))("forgotTitle"));

async function FormWithLinkError({ searchParams }: Pick<PageProps<"/[locale]/forgot-password">, "searchParams">) {
  const { error } = await searchParams;
  return <ForgotPasswordForm linkInvalid={error === "link_invalid"} />;
}

export default async function ForgotPasswordPage({ searchParams }: PageProps<"/[locale]/forgot-password">) {
  const t = await getT("auth");
  return (
    <AuthShell subtitle={t("forgotSubtitle")}>
      {/* The fallback takes no input: it is replaced, and typed text would be lost. */}
      <ClientMessages namespaces={["auth"]}>
        <Suspense fallback={<fieldset disabled><ForgotPasswordForm /></fieldset>}>
          <FormWithLinkError searchParams={searchParams} />
        </Suspense>
      </ClientMessages>
    </AuthShell>
  );
}
