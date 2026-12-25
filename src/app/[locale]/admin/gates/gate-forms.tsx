"use client";

import { useNotice, useT } from "@/i18n/provider";
import { Ban, Plus } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";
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
import { Label } from "@/components/ui/label";
import { useHydrated } from "@/lib/use-hydrated";
import { createGateDevice, revokeGateDevice } from "../actions";

export function NewGateForm() {
  const t = useT("admin");
  const tn = useNotice();
  const [name, setName] = useState("");
  const [created, setCreated] = useState<{ name: string; key: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hydrated = useHydrated();
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await createGateDevice(name);
      setError(result.ok ? null : tn(result.message));
      setCreated(result.ok ? { name, key: result.key } : null);
      if (result.ok) setName("");
    });
  }

  return (
    <div className="space-y-3">
      <form method="post" onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-2">
          <Label htmlFor="gate-name">{t("newGateName")}</Label>
          <Input
            id="gate-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("gatePlaceholder")}
            maxLength={40}
            required
            className="h-10"
          />
        </div>
        <Button type="submit" className="h-10" disabled={pending || !hydrated}>
          <Plus /> {t("createKey")}
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {created && (
        <div role="status" className="space-y-2 rounded-lg bg-warning/15 p-4 text-sm">
          <p>
            {t.rich("keyCreated", { name: <span className="font-medium">{created.name}</span> })}
          </p>
          <code className="block rounded bg-background p-2 font-mono text-xs break-all">{created.key}</code>
        </div>
      )}
    </div>
  );
}

export function RevokeGateButton({ id, name }: { id: string; name: string }) {
  const t = useT("admin");
  const common = useT("common");
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant="ghost" size="sm" className="text-destructive" />}>
        <Ban /> {t("revoke")}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("revokeTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("revokeText", { name })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{common("cancel")}</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                await revokeGateDevice(id);
                setOpen(false);
              })
            }
          >
            {t("revoke")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
