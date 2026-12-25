"use client";

import type { Key } from "@/i18n/translate";
import { useNotice, useT } from "@/i18n/provider";
import { Ban, DoorOpen, Loader2, Snowflake, Sun, Undo2 } from "lucide-react";
import { useState, useTransition, type ReactElement, type ReactNode } from "react";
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
import { Input } from "@/components/ui/input";
import type { PanelRole } from "@/lib/admin/auth";
import { FREEZE_MAX_DAYS_PER_YEAR } from "@/lib/subscriptions/freeze-rules";
import type { DisplayStatus } from "@/lib/subscriptions/labels";
import { cn } from "@/lib/utils";
import {
  cancelMemberSubscription,
  freezeMemberSubscription,
  manualBypass,
  resumeMemberSubscription,
  unfreezeMemberSubscription,
  type AdminActionResult,
  type CancelMode,
} from "./actions";

const MANUAL_NOTE_MAX_LENGTH = 200;
const CANCEL_MODES: { value: CancelMode; title: Key<"admin">; description: Key<"admin"> }[] = [
  {
    value: "period_end",
    title: "cancelAtEnd",
    description: "cancelAtEndText",
  },
  { value: "now", title: "cancelNow", description: "cancelNowText" },
];

export interface MemberActionsProps {
  viewerRole: PanelRole;
  userId: string;
  memberName: string;
  subscriptionId: string | null;
  status: DisplayStatus | null;
  /** Decided on the server with the same rules as the gate. */
  canEnter: boolean;
  cancelAtPeriodEnd: boolean;
}

/** One shared pending/result state per row, so messages appear under the row. */
function useRowAction() {
  const [result, setResult] = useState<AdminActionResult | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<AdminActionResult>, onSuccess?: () => void) =>
    startTransition(async () => {
      const outcome = await action();
      setResult(outcome);
      if (outcome.ok) onSuccess?.();
    });
  return { result, setResult, pending, run };
}

export function MemberActions(props: MemberActionsProps) {
  const { viewerRole, userId, memberName, subscriptionId, status, canEnter, cancelAtPeriodEnd } = props;
  const t = useT("admin");
  const tn = useNotice();
  const row = useRowAction();
  const isAdmin = viewerRole === "admin";
  const live = subscriptionId !== null && status !== null && status !== "canceled";

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap items-center justify-end gap-1">
        {canEnter && <BypassDialog userId={userId} memberName={memberName} row={row} />}
        {isAdmin && live && status === "active" && !cancelAtPeriodEnd && (
          <FreezeDialog subscriptionId={subscriptionId} memberName={memberName} row={row} />
        )}
        {isAdmin && live && (status === "frozen" || status === "paused") && (
          <Button
            variant="ghost"
            size="sm"
            disabled={row.pending}
            onClick={() => row.run(() => unfreezeMemberSubscription(subscriptionId))}
            title={t("unfreezeTitle")}
          >
            <Sun /> <span className="sr-only xl:not-sr-only">{t("unfreeze")}</span>
          </Button>
        )}
        {isAdmin && live && cancelAtPeriodEnd && (
          <Button
            variant="ghost"
            size="sm"
            disabled={row.pending}
            onClick={() => row.run(() => resumeMemberSubscription(subscriptionId))}
            title={t("undoTitle")}
          >
            <Undo2 /> <span className="sr-only xl:not-sr-only">{t("undo")}</span>
          </Button>
        )}
        {isAdmin && live && (
          <CancelDialog
            subscriptionId={subscriptionId}
            memberName={memberName}
            cancelAtPeriodEnd={cancelAtPeriodEnd}
            row={row}
          />
        )}
      </div>
      {row.result && (
        <p role="status" className={cn("max-w-56 text-right text-xs", row.result.ok ? "text-success" : "text-destructive")}>
          {tn(row.result.message)}
        </p>
      )}
    </div>
  );
}

type Row = ReturnType<typeof useRowAction>;

function ActionDialog({
  trigger,
  title,
  description,
  confirmLabel,
  destructive = false,
  row,
  onConfirm,
  onOpen,
  children,
}: {
  trigger: ReactElement;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  row: Row;
  onConfirm: (close: () => void) => void;
  onOpen?: () => void;
  children?: ReactNode;
}) {
  const common = useT("common");
  const tn = useNotice();
  const [open, setOpen] = useState(false);
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (row.pending) return;
        setOpen(next);
        if (next) {
          row.setResult(null);
          onOpen?.();
        }
      }}
    >
      <AlertDialogTrigger render={trigger} />
      <AlertDialogContent className="data-[size=default]:sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        {open && row.result && !row.result.ok && (
          <p role="alert" className="text-sm text-destructive">
            {tn(row.result.message)}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={row.pending}>{common("cancel")}</AlertDialogCancel>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={row.pending}
            onClick={() => onConfirm(() => setOpen(false))}
          >
            {row.pending && <Loader2 className="animate-spin" />}
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function BypassDialog({ userId, memberName, row }: { userId: string; memberName: string; row: Row }) {
  const t = useT("admin");
  const [note, setNote] = useState("");
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="sm" title={t("manualEntry")}>
          <DoorOpen /> <span className="sr-only xl:not-sr-only">{t("entryAction")}</span>
        </Button>
      }
      title={t("manualEntry")}
      description={
        t.rich("entryText", { name: <span className="font-medium text-foreground">{memberName}</span> })
      }
      confirmLabel={t("recordEntry")}
      row={row}
      onOpen={() => setNote("")}
      onConfirm={(close) => row.run(() => manualBypass(userId, note), close)}
    >
      <div className="space-y-2">
        <label htmlFor={`note-${userId}`} className="text-sm font-medium">
          {t("note")} <span className="font-normal text-muted-foreground">{t("optional")}</span>
        </label>
        <input
          id={`note-${userId}`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={MANUAL_NOTE_MAX_LENGTH}
          placeholder={t("notePlaceholder")}
          disabled={row.pending}
          className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </div>
    </ActionDialog>
  );
}

function FreezeDialog({ subscriptionId, memberName, row }: { subscriptionId: string; memberName: string; row: Row }) {
  const t = useT("admin");
  const [days, setDays] = useState(14);
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="sm" title={t("freezeTitle")}>
          <Snowflake /> <span className="sr-only xl:not-sr-only">{t("freeze")}</span>
        </Button>
      }
      title={t("freezeTitle")}
      description={
        t.rich("freezeText", {
          name: <span className="font-medium text-foreground">{memberName}</span>,
          max: FREEZE_MAX_DAYS_PER_YEAR,
        })
      }
      confirmLabel={t("freeze")}
      row={row}
      onOpen={() => setDays(14)}
      onConfirm={(close) => row.run(() => freezeMemberSubscription(subscriptionId, days), close)}
    >
      <div className="flex items-center gap-3">
        <label htmlFor={`freeze-${subscriptionId}`} className="text-sm font-medium">
          {t("freezeDays")}
        </label>
        <Input
          id={`freeze-${subscriptionId}`}
          type="number"
          min={1}
          max={FREEZE_MAX_DAYS_PER_YEAR}
          value={days}
          onChange={(e) => setDays(e.target.valueAsNumber || 1)}
          disabled={row.pending}
          className="w-24"
        />
      </div>
    </ActionDialog>
  );
}

function CancelDialog({
  subscriptionId,
  memberName,
  cancelAtPeriodEnd,
  row,
}: {
  subscriptionId: string;
  memberName: string;
  cancelAtPeriodEnd: boolean;
  row: Row;
}) {
  const t = useT("admin");
  const initial: CancelMode = cancelAtPeriodEnd ? "now" : "period_end";
  const [mode, setMode] = useState<CancelMode>(initial);
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" title={t("cancelTitle")}>
          <Ban /> <span className="sr-only xl:not-sr-only">{t("cancel")}</span>
        </Button>
      }
      title={t("cancelTitle")}
      description={
        t.rich("cancelText", { name: <span className="font-medium text-foreground">{memberName}</span> })
      }
      confirmLabel={mode === "now" ? t("cancelNow") : t("cancelAtEnd")}
      destructive
      row={row}
      onOpen={() => setMode(initial)}
      onConfirm={(close) => row.run(() => cancelMemberSubscription(subscriptionId, mode), close)}
    >
      <OptionList
        name={`cancel-${subscriptionId}`}
        legend={t("cancelType")}
        disabled={row.pending}
        options={CANCEL_MODES.map((m) => {
          const unavailable = m.value === "period_end" && cancelAtPeriodEnd;
          return {
            key: m.value,
            title: t(m.title),
            description: unavailable ? t("alreadyEnding") : t(m.description),
            checked: mode === m.value,
            disabled: unavailable,
            onSelect: () => setMode(m.value),
          };
        })}
      />
    </ActionDialog>
  );
}

function OptionList({
  name,
  legend,
  disabled,
  options,
}: {
  name: string;
  legend: string;
  disabled: boolean;
  options: { key: string; title: string; description?: string; checked: boolean; disabled?: boolean; onSelect: () => void }[];
}) {
  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="sr-only">{legend}</legend>
      {options.map((o) => (
        <label
          key={o.key}
          className={cn(
            "flex cursor-pointer gap-3 rounded-lg border p-3 text-sm transition-colors has-checked:border-primary has-checked:bg-primary/5",
            o.disabled && "cursor-not-allowed opacity-50",
          )}
        >
          <input
            type="radio"
            name={name}
            checked={o.checked}
            disabled={o.disabled}
            onChange={o.onSelect}
            className="mt-0.5 accent-primary"
          />
          <span>
            <span className="block font-medium">{o.title}</span>
            {o.description && <span className="text-muted-foreground">{o.description}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
