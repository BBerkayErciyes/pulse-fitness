import { planName } from "@/lib/subscriptions/plan-label";
import { privatePage } from "@/lib/site";
import { getT } from "@/i18n/server";
import { formatDate, formatDateTime } from "@/i18n/format";
import { ArrowLeft, CheckCircle2, XCircle } from "lucide-react";
import type { Metadata } from "next";
import { Link } from "@/i18n/link";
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
import { cn } from "@/lib/utils";
import { isUuid } from "@/lib/uuid";
import { canEnterNow, requestTime } from "../../can-enter";
import { fullName } from "../../format";
import { MemberActions } from "../../member-actions";

export const generateMetadata = async (): Promise<Metadata> => privatePage((await getT("admin"))("titleMember"));

export default async function MemberPage({ params }: PageProps<"/[locale]/admin/members/[id]">) {
  const t = await getT("admin");
  return (
    <>
      <Link href="/admin" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-2 text-muted-foreground")}>
        <ArrowLeft /> {t("members")}
      </Link>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <Member params={params} />
      </Suspense>
    </>
  );
}

async function Member({ params }: Pick<PageProps<"/[locale]/admin/members/[id]">, "params">) {
  const viewer = await requireStaff();
  const [t, common, reasons, legal] = await Promise.all([getT("admin"), getT("common"), getT("adminReasons"), getT("legal")]);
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
  const name = fullName(member.firstName, member.lastName, t("unnamed"));

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
          <p className="text-sm text-muted-foreground">
            {member.email ?? t("noEmail")} · {member.phone ?? t("noPhone")} · {t("memberSince", { date: formatDate(t.locale, member.joinedAt) })}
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
        <Section title={t("membership")} description={t("membershipHint")}>
          {member.displayStatus && member.currentPeriodEnd ? (
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <Fact label={t("colStatus")}>
                <StatusBadge status={member.displayStatus} />
              </Fact>
              <Fact label={t("colPlan")}>{plan && member.planId && planName(t.locale, member.planId, plan)}</Fact>
              <Fact label={member.cancelAtPeriodEnd || member.status === "canceled" ? t("end") : t("renewal")}>
                {formatDate(t.locale, member.currentPeriodEnd)}
              </Fact>
              <Fact label={t("freezeLeft")}>{common("days", { count: freezeDaysLeft })}</Fact>
              {member.displayStatus === "frozen" && member.frozenUntil && (
                <Fact label={t("freezeEnd")}>{formatDate(t.locale, member.frozenUntil)}</Fact>
              )}
              {member.pastDueSince && (
                <Fact label={t("paymentDelay")}>{t("since", { date: formatDate(t.locale, member.pastDueSince) })}</Fact>
              )}
            </dl>
          ) : (
            <Empty>{t("neverMember")}</Empty>
          )}
        </Section>

        <Section title={t("recentEntries")} description={t("totalRecords", { count: visitCount })}>
          {visits.length === 0 ? (
            <Empty>{t("noEntries")}</Empty>
          ) : (
            <>
              <ul className="divide-y divide-border text-sm">
                {visits.map((v) => (
                  <li key={v.id} className="flex items-center gap-2 py-2">
                    {v.granted ? (
                      <CheckCircle2 className="size-4 shrink-0 text-success" aria-label={t("granted")} />
                    ) : (
                      <XCircle className="size-4 shrink-0 text-destructive" aria-label={t("denied")} />
                    )}
                    <span className="flex-1">
                      {v.reason ? (reasons.find(v.reason) ?? v.reason) : t("granted")}
                    </span>
                    <time dateTime={v.createdAt.toISOString()} className="text-xs text-muted-foreground tabular-nums">
                      {formatDateTime(t.locale, v.createdAt)}
                    </time>
                  </li>
                ))}
              </ul>
              <Link
                href={`/admin/access-logs?member=${id}`}
                className="mt-3 inline-block text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                {t("allEntries")}
              </Link>
            </>
          )}
        </Section>

        <Section title={t("freezes")} description={t("freezesHint")}>
          {history.freezes.length === 0 ? (
            <Empty>{t("neverFrozen")}</Empty>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {history.freezes.map((f) => (
                <li key={f.id} className="flex justify-between gap-4 py-2">
                  <span>
                    {formatDate(t.locale, f.frozenFrom)} – {formatDate(t.locale, f.frozenUntil)}
                  </span>
                  <span className="text-muted-foreground">
                    {t(f.byAdmin ? "requestedByAdmin" : "requestedByMember", { count: f.requestedDays })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title={t("consents")} description={t("consentsHint")}>
          {history.consents.length === 0 ? (
            <Empty>{t("noConsents")}</Empty>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {history.consents.map((c) => (
                <li key={`${c.document}-${c.version}`} className="flex justify-between gap-4 py-2">
                  <span>{legal.find(legalDocument(c.document)?.title) ?? c.document}</span>
                  <span className="shrink-0 text-muted-foreground">
                    {c.version} · {formatDate(t.locale, c.acceptedAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        {history.subscriptions.length > 1 && (
          <Section title={t("earlier")} description={t("newestFirst")}>
            <ul className="divide-y divide-border text-sm">
              {history.subscriptions
                .filter((s) => s.id !== member.subscriptionId)
                .map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-4 py-2">
                    <span>
                      {formatDate(t.locale, s.createdAt)} – {formatDate(t.locale, s.canceledAt ?? s.currentPeriodEnd)}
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
