"use client";

import { useNotice, useT } from "@/i18n/provider";
import { formatLongDate } from "@/i18n/format";
import { Loader2, Snowflake, Sun } from "lucide-react";
import { useState, useTransition } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/subscriptions/stripe-actions";
import { cn } from "@/lib/utils";
import { freezeMySubscription, unfreezeMySubscription } from "./freeze-actions";

const DAY_MS = 24 * 60 * 60 * 1000;


/** Freeze button for an active yearly membership. */
export function FreezeButton({ maxDays, now, renewsAt }: { maxDays: number; now: number; renewsAt: number }) {
  const t = useT("member");
  const common = useT("common");
  const tn = useNotice();
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState(Math.min(14, maxDays));
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        if (next) setResult(null);
      }}
    >
      <AlertDialogTrigger render={<Button variant="outline" />}>
        <Snowflake /> {t("freeze")}
      </AlertDialogTrigger>
      <AlertDialogContent className="data-[size=default]:sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{t("freezeTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("freezeText")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-3">
          <label htmlFor="freeze-days" className="flex items-baseline justify-between text-sm font-medium">
            {t("freezeLength")}
            <output htmlFor="freeze-days" className="text-lg tabular-nums">
              {common("days", { count: days })}
            </output>
          </label>
          <input
            id="freeze-days"
            type="range"
            min={1}
            max={maxDays}
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            disabled={pending}
            className="h-6 w-full accent-primary"
          />
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg bg-muted/60 p-3">
              <dt className="text-xs text-muted-foreground">{t("freezeEnds")}</dt>
              <dd className="mt-1 font-medium">{formatLongDate(t.locale, now + days * DAY_MS)}</dd>
            </div>
            <div className="rounded-lg bg-muted/60 p-3">
              <dt className="text-xs text-muted-foreground">{t("newRenewal")}</dt>
              <dd className="mt-1 font-medium">{formatLongDate(t.locale, renewsAt + days * DAY_MS)}</dd>
            </div>
          </dl>
        </div>
        {result && !result.ok && (
          <p role="alert" className="text-sm text-destructive">
            {tn(result.message)}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{common("cancel")}</AlertDialogCancel>
          <Button
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const outcome = await freezeMySubscription(days);
                setResult(outcome);
                if (outcome.ok) setOpen(false);
              })
            }
          >
            {pending && <Loader2 className="animate-spin" />} {t("freezeConfirm")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function UnfreezeButton() {
  const t = useT("member");
  const tn = useNotice();
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="space-y-2">
      <Button
        variant="outline"
        disabled={pending}
        onClick={() => startTransition(async () => setResult(await unfreezeMySubscription()))}
      >
        {pending ? <Loader2 className="animate-spin" /> : <Sun />} {t("unfreeze")}
      </Button>
      {result && (
        <p role="status" className={cn("text-sm", result.ok ? "text-success" : "text-destructive")}>
          {tn(result.message)}
        </p>
      )}
    </div>
  );
}
