import { privatePage } from "@/lib/site";
import { getT } from "@/i18n/server";
import { ClientMessages } from "@/i18n/client-messages";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { ResetPasswordForm } from "./reset-password-form";

export const generateMetadata = async (): Promise<Metadata> => privatePage((await getT("auth"))("newPasswordTitle"));

export default async function ResetPasswordPage() {
  const t = await getT("auth");
  return (
    <AuthShell subtitle={t("newPasswordSubtitle")}>
      <ClientMessages namespaces={["auth"]}>
        <ResetPasswordForm />
      </ClientMessages>
    </AuthShell>
  );
}
