import { privatePage } from "@/lib/site";
import { getT } from "@/i18n/server";
import { formatDate, formatDateTime } from "@/i18n/format";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/admin/auth";
import { listGateDevices } from "@/lib/admin/queries";
import { NewGateForm, RevokeGateButton } from "./gate-forms";

export const generateMetadata = async (): Promise<Metadata> => privatePage((await getT("admin"))("titleGates"));

export default async function GatesPage() {
  const t = await getT("admin");
  return (
    <>
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">{t("gates")}</h1>
        <p className="text-sm text-muted-foreground">{t("gatesHint")}</p>
      </section>
      <Card>
        <CardHeader>
          <CardTitle>{t("deviceKeys")}</CardTitle>
          <CardDescription>{t("deviceKeysHint")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <Suspense fallback={<Skeleton className="h-40 w-full" />}>
            <Gates />
          </Suspense>
        </CardContent>
      </Card>
    </>
  );
}

async function Gates() {
  await requireAdmin("/admin/gates");
  const t = await getT("admin");
  const devices = await listGateDevices();
  return (
    <>
      <NewGateForm />
      {devices.length === 0 ? (
        <p className="rounded-lg bg-muted p-6 text-center text-sm text-muted-foreground">{t("noDevices")}</p>
      ) : (
        <ul className="divide-y divide-border">
          {devices.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <div>
                <p className="font-medium">{d.name}</p>
                <p className="text-xs text-muted-foreground">
                  {t("addedOn", { date: formatDate(t.locale, d.createdAt) })} ·{" "}
                  {d.lastSeenAt ? t("lastSeen", { date: formatDateTime(t.locale, d.lastSeenAt) }) : t("neverSeen")}
                </p>
              </div>
              {d.revokedAt ? (
                <span className="text-xs text-muted-foreground">{t("revokedOn", { date: formatDate(t.locale, d.revokedAt) })}</span>
              ) : (
                <RevokeGateButton id={d.id} name={d.name} />
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
