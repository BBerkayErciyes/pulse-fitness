import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "Şifremi Unuttum", robots: { index: false, follow: false } };

async function FormWithLinkError({ searchParams }: Pick<PageProps<"/forgot-password">, "searchParams">) {
  const { error } = await searchParams;
  return <ForgotPasswordForm linkInvalid={error === "link_invalid"} />;
}

export default function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  return (
    <AuthShell subtitle="Şifreni mi unuttun? Sana bir sıfırlama bağlantısı gönderelim.">
      {/* The fallback takes no input: it is replaced, and typed text would be lost. */}
      <Suspense fallback={<fieldset disabled><ForgotPasswordForm /></fieldset>}>
        <FormWithLinkError searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
