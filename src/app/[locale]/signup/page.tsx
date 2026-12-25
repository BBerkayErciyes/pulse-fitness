import { alternates } from "@/lib/site";
import { getT } from "@/i18n/server";
import { ClientMessages } from "@/i18n/client-messages";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { SignUpForm } from "./signup-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("auth");
  return { title: t("signupTitle"), description: t("signupDescription"), alternates: alternates(t.locale, "/signup") };
}

export default async function SignUpPage() {
  const t = await getT("auth");
  return (
    <AuthShell subtitle={t("signupSubtitle")}>
      <ClientMessages namespaces={["auth", "legal", "notices"]}>
        <SignUpForm />
      </ClientMessages>
    </AuthShell>
  );
}
