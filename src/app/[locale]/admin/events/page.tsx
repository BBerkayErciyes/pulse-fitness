import { privatePage } from "@/lib/site";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/admin/auth";
import { listFailedEvents } from "@/lib/admin/queries";
import { RetryEventButton } from "./retry-event-button";

export const generateMetadata = async (): Promise<Metadata> => privatePage((await getT("admin"))("titleEvents"));

export default async function EventsPage() {
  const t = await getT("admin");
  return (
    <>
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">{t("paymentEvents")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("paymentEventsHint")}
        </p>
      </section>
      <Card>
        <CardHeader>
          <CardTitle>{t("failedEvents")}</CardTitle>
          <CardDescription>{t("failedEventsHint")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<Skeleton className="h-32 w-full" />}>
            <FailedEvents />
          </Suspense>
        </CardContent>
      </Card>
    </>
  );
}

async function FailedEvents() {
  await requireAdmin("/admin/events");
  const t = await getT("admin");
  const events = await listFailedEvents();
  if (events.length === 0) {
    return <p className="rounded-lg bg-muted p-6 text-center text-sm text-muted-foreground">{t("noEvents")}</p>;
  }
  return (
    <ul className="divide-y divide-border">
      {events.map((e) => (
        <li key={e.id} className="flex flex-col gap-3 py-3 text-sm sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <p className="font-medium">{e.type}</p>
            <p className="break-words text-destructive">{e.error}</p>
            <p className="text-xs break-all text-muted-foreground">
              {formatDateTime(t.locale, e.createdAt)} · {t("attempts", { count: e.attempts })} · {e.eventId}
            </p>
          </div>
          <RetryEventButton id={e.id} />
        </li>
      ))}
    </ul>
  );
}
