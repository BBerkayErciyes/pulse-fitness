import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/admin/auth";
import { listFailedEvents } from "@/lib/admin/queries";
import { formatDateTime } from "../format";
import { RetryEventButton } from "./retry-event-button";

export const metadata: Metadata = { title: "Yönetim · Ödeme Olayları", robots: { index: false, follow: false } };

export default function EventsPage() {
  return (
    <>
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">Ödeme olayları</h1>
        <p className="text-sm text-muted-foreground">
          Stripe&apos;tan gelen ve kendiliğinden işlenemeyen bildirimler; her biri elle kontrol ister
        </p>
      </section>
      <Card>
        <CardHeader>
          <CardTitle>İşlenemeyen olaylar</CardTitle>
          <CardDescription>Sorunu Stripe&apos;ta düzelttikten sonra tekrar dene</CardDescription>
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
  const events = await listFailedEvents();
  if (events.length === 0) {
    return <p className="rounded-lg bg-muted p-6 text-center text-sm text-muted-foreground">Bekleyen sorun yok.</p>;
  }
  return (
    <ul className="divide-y divide-border">
      {events.map((e) => (
        <li key={e.id} className="flex flex-col gap-3 py-3 text-sm sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <p className="font-medium">{e.type}</p>
            <p className="break-words text-destructive">{e.error}</p>
            <p className="text-xs break-all text-muted-foreground">
              {formatDateTime(e.createdAt)} · {e.attempts} deneme · {e.eventId}
            </p>
          </div>
          <RetryEventButton id={e.id} />
        </li>
      ))}
    </ul>
  );
}
