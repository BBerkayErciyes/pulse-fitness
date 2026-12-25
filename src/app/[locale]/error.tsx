"use client";

import { useEffect } from "react";
import { StatusPage } from "@/components/status-page";
import { Button, buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/link";
import { useT } from "@/i18n/provider";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useT("errors");
  const common = useT("common");
  useEffect(() => console.error(error), [error]);
  // Matches the server log line; the message itself is hidden in production.
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : undefined;

  return (
    <StatusPage code={digest && t("code", { digest })} title={t("title")} text={t("text")}>
      <Button size="lg" onClick={() => retry()}>
        {t("retry")}
      </Button>
      <Link href="/" className={buttonVariants({ variant: "outline", size: "lg" })}>
        {common("home")}
      </Link>
    </StatusPage>
  );
}
