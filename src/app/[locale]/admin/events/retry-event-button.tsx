"use client";

import { useNotice, useT } from "@/i18n/provider";
import { RefreshCw } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { retryWebhookEvent, type AdminActionResult } from "../actions";

export function RetryEventButton({ id }: { id: string }) {
  const common = useT("common");
  const tn = useNotice();
  const [result, setResult] = useState<AdminActionResult | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="shrink-0 space-y-1 sm:text-right">
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() => startTransition(async () => setResult(await retryWebhookEvent(id)))}
      >
        <RefreshCw className={pending ? "animate-spin" : undefined} /> {common("tryAgain")}
      </Button>
      {result && !result.ok && (
        <p role="alert" className="max-w-56 text-xs text-destructive">
          {tn(result.message)}
        </p>
      )}
    </div>
  );
}
