"use client";

import { useT } from "@/i18n/provider";
import { DoorClosed, DoorOpen, ScanLine } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { DEMO_ACCOUNTS, type DemoAccountKey } from "@/lib/demo";
import { cn } from "@/lib/utils";
import { issueDemoCode, scanDemoCode, skipReentryBlock, type GateAnswer } from "./actions";

export function Simulator() {
  const t = useT("demo");
  const [member, setMember] = useState<DemoAccountKey>("member");
  const [code, setCode] = useState<{ token: string; deadline: number } | null>(null);
  const [now, setNow] = useState(0);
  const [answer, setAnswer] = useState<GateAnswer | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!code) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [code]);

  const seconds = code ? Math.max(0, Math.ceil((code.deadline - now) / 1000)) : 0;

  function choose(key: DemoAccountKey) {
    setMember(key);
    setCode(null);
    setAnswer(null);
    setMessage(null);
  }

  const run = (action: () => Promise<boolean>) =>
    startTransition(async () => {
      setMessage(null);
      const ok = await action().catch(() => false);
      if (!ok) setMessage(t("failed"));
    });

  const issue = () =>
    run(async () => {
      const issued = await issueDemoCode(member);
      if (!issued) return false;
      const received = Date.now();
      setNow(received);
      setCode({ token: issued.token, deadline: received + issued.ttlSeconds * 1000 });
      setAnswer(null);
      return true;
    });

  const scan = () =>
    run(async () => {
      const result = code && (await scanDemoCode(member, code.token));
      if (!result) return false;
      setAnswer(result);
      return true;
    });

  const skip = () =>
    run(async () => {
      const ok = await skipReentryBlock(member);
      if (ok) setMessage(t("skipped"));
      return ok;
    });

  const open = answer?.body.action === "open";

  return (
    <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr_1fr]">
      <fieldset className="space-y-2">
        <legend className="mb-2 font-medium">{t("step1")}</legend>
        {DEMO_ACCOUNTS.map((a) => (
          <label
            key={a.key}
            className="flex cursor-pointer items-center gap-3 rounded-lg border bg-card p-3 has-checked:border-primary has-checked:bg-primary/5 has-focus-visible:ring-2 has-focus-visible:ring-ring"
          >
            <input
              type="radio"
              name="member"
              className="size-4 accent-primary"
              checked={member === a.key}
              disabled={pending}
              onChange={() => choose(a.key)}
            />
            <span>
              <span className="block text-sm font-medium">{a.name ?? t("overdueLabel")}</span>
              <span className="block text-xs text-muted-foreground">{t(a.note)}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <section aria-labelledby="phone" className="flex flex-col gap-3">
        <h2 id="phone" className="font-medium">
          {t("step2")}
        </h2>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-lg border bg-card p-5">
          {code ? (
            <>
              <div className={cn("rounded-xl bg-white p-3 ring-1 ring-foreground/10", seconds === 0 && "opacity-30")}>
                <QRCodeSVG value={code.token} size={180} level="M" className="h-auto w-full max-w-45" aria-label={t("qrLabel")} />
              </div>
              <p className="text-sm tabular-nums" role="timer">
                {seconds > 0 ? t("secondsValid", { count: seconds }) : t("expired")}
              </p>
            </>
          ) : (
            <p className="max-w-52 py-16 text-center text-sm text-muted-foreground">{t("noCode")}</p>
          )}
        </div>
        <Button onClick={issue} disabled={pending} variant={code ? "outline" : "default"} size="lg">
          {code ? t("createNew") : t("create")}
        </Button>
      </section>

      <section aria-labelledby="gate" className="flex flex-col gap-3">
        <h2 id="gate" className="font-medium">
          {t("step3")}
        </h2>
        <div
          role="status"
          className={cn(
            "flex min-h-56 flex-1 flex-col items-center justify-center gap-3 rounded-lg border p-5 text-center",
            !answer && "bg-card text-muted-foreground",
            answer && (open ? "border-success bg-success/15" : "border-destructive bg-destructive/10"),
          )}
        >
          {!answer && <p className="text-sm">{t("waiting")}</p>}
          {answer && (
            <>
              {open ? <DoorOpen className="size-12 text-success" aria-hidden /> : <DoorClosed className="size-12 text-destructive" aria-hidden />}
              <p className="text-lg font-semibold">{open ? t("opened") : t("closed")}</p>
              <p className="text-sm">{answer.body.message}</p>
            </>
          )}
        </div>
        <Button onClick={scan} disabled={pending || !code} size="lg">
          <ScanLine /> {answer ? t("scanAgain") : t("scan")}
        </Button>
      </section>

      <div className="space-y-3 lg:col-span-3">
        <p aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
          {message}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <Button variant="outline" onClick={skip} disabled={pending}>
            {t("skip")}
          </Button>
          <span className="text-muted-foreground">
            {t("skipHint")}
          </span>
        </div>
        {answer && (
          <details className="rounded-lg border p-3 text-sm">
            <summary className="cursor-pointer font-medium">{t("answer")}</summary>
            <pre className="mt-3 overflow-x-auto font-mono text-xs">
              {`HTTP ${answer.status}\n${JSON.stringify(answer.body, null, 2)}`}
            </pre>
          </details>
        )}
      </div>
    </div>
  );
}
