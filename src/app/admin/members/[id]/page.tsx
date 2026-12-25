import { ArrowLeft, CheckCircle2, XCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { StatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireStaff } from "@/lib/admin/auth";
import { getMemberHistory, listAccessLogs, listMembers } from "@/lib/admin/queries";
import { legalDocument } from "@/lib/legal/documents";
import { getPlanInfo } from "@/lib/subscriptions/dashboard";
import { getRemainingFreezeDays } from "@/lib/subscriptions/freeze";
import { ADMIN_ACCESS_REASON_LABELS } from "@/lib/subscriptions/labels";
import { cn } from "@/lib/utils";
import { isUuid } from "@/lib/uuid";
import { canEnterNow, requestTime } from "../../can-enter";
import { formatDate, formatDateTime, fullName } from "../../format";
import { MemberActions } from "../../member-actions";

export const metadata: Metadata = { title: "Yönetim · Üye", robots: { index: false, follow: false } };

export default function MemberPage({ params }: PageProps<"/admin/members/[id]">) {
  return (
    <>
      <Link href="/admin" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-2 text-muted-foreground")}>
        <ArrowLeft /> Üyeler
      </Link>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <Member params={params} />
      </Suspense>
    </>
  );
}

async function Member({ params }: Pick<PageProps<"/admin/members/[id]">, "params">) {
  const viewer = await requireStaff();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const {
    rows: [member],
  } = await listMembers({ id });
  if (!member) notFound();

  const [history, { rows: visits, total: visitCount }, freezeDaysLeft, plan] = await Promise.all([
    getMemberHistory(id),
    listAccessLogs({ result: null, userId: id, pageSize: 10 }),
    getRemainingFreezeDays(id),
    member.planId ? getPlanInfo(member.planId) : null,
  ]);
  const name = fullName(member.firstName, member.lastName);

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
          <p className="text-sm text-muted-foreground">
            {member.email ?? "E-posta yok"} · {member.phone ?? "Telefon yok"} · {formatDate(member.joinedAt)} tarihinden
            beri üye
          </p>
        </div>
        <MemberActions
          viewerRole={viewer.role}
          userId={member.id}
          memberName={name}
          subscriptionId={member.subscriptionId}
          status={member.displayStatus}
          canEnter={canEnterNow(member, requestTime())}
          cancelAtPeriodEnd={member.cancelAtPeriodEnd ?? false}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Üyelik" description="Güncel ya da son abonelik">
          {member.displayStatus && member.currentPeriodEnd ? (
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <Fact label="Durum">
                <StatusBadge status={member.displayStatus} />
              </Fact>
              <Fact label="Paket">{plan?.name}</Fact>
              <Fact label={member.cancelAtPeriodEnd || member.status === "canceled" ? "Bitiş" : "Yenilenme"}>
                {formatDate(member.currentPeriodEnd)}
              </Fact>
              <Fact label="Kalan dondurma hakkı">{freezeDaysLeft} gün</Fact>
              {member.displayStatus === "frozen" && member.frozenUntil && (
                <Fact label="Dondurma bitişi">{formatDate(member.frozenUntil)}</Fact>
              )}
              {member.pastDueSince && <Fact label="Ödeme gecikmesi">{formatDate(member.pastDueSince)} tarihinden beri</Fact>}
            </dl>
          ) : (
            <Empty>Hiç üyelik almamış.</Empty>
          )}
        </Section>

        <Section title="Son geçişler" description={`Toplam ${visitCount} kayıt`}>
          {visits.length === 0 ? (
            <Empty>Geçiş kaydı yok.</Empty>
          ) : (
            <>
              <ul className="divide-y divide-border text-sm">
                {visits.map((v) => (
                  <li key={v.id} className="flex items-center gap-2 py-2">
                    {v.granted ? (
                      <CheckCircle2 className="size-4 shrink-0 text-success" aria-label="Giriş" />
                    ) : (
                      <XCircle className="size-4 shrink-0 text-destructive" aria-label="Ret" />
                    )}
                    <span className="flex-1">
                      {v.reason ? (ADMIN_ACCESS_REASON_LABELS[v.reason] ?? v.reason) : "Giriş yapıldı"}
                    </span>
                    <time dateTime={v.createdAt.toISOString()} className="text-xs text-muted-foreground tabular-nums">
                      {formatDateTime(v.createdAt)}
                    </time>
                  </li>
                ))}
              </ul>
              <Link
                href={`/admin/access-logs?member=${id}`}
                className="mt-3 inline-block text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                Tüm geçişler
              </Link>
            </>
          )}
        </Section>

        <Section title="Dondurmalar" description="365 günde en fazla 30 gün">
          {history.freezes.length === 0 ? (
            <Empty>Üyelik hiç dondurulmamış.</Empty>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {history.freezes.map((f) => (
                <li key={f.id} className="flex justify-between gap-4 py-2">
                  <span>
                    {formatDate(f.frozenFrom)} – {formatDate(f.frozenUntil)}
                  </span>
                  <span className="text-muted-foreground">
                    {f.requestedDays} gün istendi · {f.byAdmin ? "yönetici" : "üye"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Yasal onaylar" description="Kabul edilen metinler ve sürümleri">
          {history.consents.length === 0 ? (
            <Empty>Onay kaydı yok.</Empty>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {history.consents.map((c) => (
                <li key={`${c.document}-${c.version}`} className="flex justify-between gap-4 py-2">
                  <span>{legalDocument(c.document)?.title ?? c.document}</span>
                  <span className="shrink-0 text-muted-foreground">
                    {c.version} · {formatDate(c.acceptedAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        {history.subscriptions.length > 1 && (
          <Section title="Önceki abonelikler" description="En yenisi üstte">
            <ul className="divide-y divide-border text-sm">
              {history.subscriptions
                .filter((s) => s.id !== member.subscriptionId)
                .map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-4 py-2">
                    <span>
                      {formatDate(s.createdAt)} – {formatDate(s.canceledAt ?? s.currentPeriodEnd)}
                    </span>
                    <StatusBadge status={s.status} />
                  </li>
                ))}
            </ul>
          </Section>
        )}
      </div>
    </div>
  );
}

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="mt-1 font-medium">{children}</dd>
  </div>
);

const Empty = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>;
