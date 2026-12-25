import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { DemoAccounts } from "@/components/demo-accounts";
import { safeNextPath } from "@/lib/safe-next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Giriş Yap",
  description: "Pulse Fitness üye paneline giriş yap: üyeliğini yönet, QR kodunla salona gir.",
  alternates: { canonical: "/login" },
};

async function LoginFormWithRedirect({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { next, error, deleted } = await searchParams;
  return (
    <>
      {deleted === "1" && (
        <p role="status" className="rounded-xl bg-muted p-4 text-center text-sm">
          Hesabın silindi, aboneliğin iptal edildi.
        </p>
      )}
      <LoginForm next={safeNextPath(next)} linkInvalid={error === "link_invalid"} />
    </>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthShell subtitle="Üye paneline giriş yap, QR kodunla salona gir.">
      {/* searchParams is request data, so it resolves behind a boundary. */}
      {/* The fallback takes no input: it is replaced, and typed text would be lost. */}
      <Suspense fallback={<fieldset disabled><LoginForm next="/dashboard" /></fieldset>}>
        <LoginFormWithRedirect searchParams={searchParams} />
      </Suspense>
      <DemoAccounts />
    </AuthShell>
  );
}
