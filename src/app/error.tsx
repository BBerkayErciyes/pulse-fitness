"use client";

import Link from "next/link";
import { useEffect } from "react";
import { StatusPage } from "@/components/status-page";
import { Button, buttonVariants } from "@/components/ui/button";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  // Matches the server log line; the message itself is hidden in production.
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : undefined;

  return (
    <StatusPage
      code={digest && `Hata kodu: ${digest}`}
      title="Bir şeyler ters gitti"
      text="Sayfa yüklenemedi. Tekrar dene; sorun sürerse birkaç dakika sonra yeniden gel."
    >
      <Button size="lg" onClick={() => retry()}>
        Tekrar dene
      </Button>
      <Link href="/" className={buttonVariants({ variant: "outline", size: "lg" })}>
        Ana sayfa
      </Link>
    </StatusPage>
  );
}
