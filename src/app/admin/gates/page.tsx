import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/admin/auth";
import { listGateDevices } from "@/lib/admin/queries";
import { formatDate, formatDateTime } from "../format";
import { NewGateForm, RevokeGateButton } from "./gate-forms";

export const metadata: Metadata = { title: "Yönetim · Turnikeler", robots: { index: false, follow: false } };

export default function GatesPage() {
  return (
    <>
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">Turnikeler</h1>
        <p className="text-sm text-muted-foreground">Her cihazın kendi anahtarı vardır ve tek başına iptal edilebilir</p>
      </section>
      <Card>
        <CardHeader>
          <CardTitle>Cihaz anahtarları</CardTitle>
          <CardDescription>Anahtar yalnızca oluşturulduğu anda gösterilir</CardDescription>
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
  const devices = await listGateDevices();
  return (
    <>
      <NewGateForm />
      {devices.length === 0 ? (
        <p className="rounded-lg bg-muted p-6 text-center text-sm text-muted-foreground">Henüz cihaz eklenmedi.</p>
      ) : (
        <ul className="divide-y divide-border">
          {devices.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <div>
                <p className="font-medium">{d.name}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDate(d.createdAt)} tarihinde eklendi ·{" "}
                  {d.lastSeenAt ? `son bağlantı ${formatDateTime(d.lastSeenAt)}` : "henüz bağlanmadı"}
                </p>
              </div>
              {d.revokedAt ? (
                <span className="text-xs text-muted-foreground">{formatDate(d.revokedAt)} tarihinde iptal edildi</span>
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
