import { planName } from "@/lib/subscriptions/plan-label";
import { getT } from "@/i18n/server";
import { formatDate, formatDateTime } from "@/i18n/format";
import { History } from "lucide-react";
import { Link } from "@/i18n/link";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import type { PanelRole } from "@/lib/admin/auth";
import type { AdminMemberRow } from "@/lib/admin/queries";
import { getPlanInfo } from "@/lib/subscriptions/dashboard";
import { cn } from "@/lib/utils";
import { fullName } from "./format";
import { canEnterNow, requestTime } from "./can-enter";
import { MemberActions } from "./member-actions";

export async function MembersTable({ rows, viewerRole }: { rows: AdminMemberRow[]; viewerRole: PanelRole }) {
  const t = await getT("admin");
  if (rows.length === 0) {
    return <p className="rounded-lg bg-muted p-6 text-center text-sm text-muted-foreground">{t("memberNotFound")}</p>;
  }

  // A handful of distinct prices at most; getPlanInfo is request-memoized.
  const planIds = [...new Set(rows.flatMap((r) => (r.planId ? [r.planId] : [])))];
  const plans = new Map(await Promise.all(planIds.map(async (id) => [id, planName(t.locale, id, await getPlanInfo(id))] as const)));

  const now = requestTime();

  return (
    <div className="relative -mx-4 overflow-x-auto px-4">
      <table className="w-full min-w-[72rem] text-left text-sm">
        <thead className="border-b text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="py-2 pr-4 font-medium">{t("colMember")}</th>
            <th scope="col" className="py-2 pr-4 font-medium">{t("colPhone")}</th>
            <th scope="col" className="py-2 pr-4 font-medium">{t("colStatus")}</th>
            <th scope="col" className="py-2 pr-4 font-medium">{t("colPlan")}</th>
            <th scope="col" className="py-2 pr-4 font-medium">{t("colPeriodEnd")}</th>
            <th scope="col" className="py-2 pr-4 font-medium">{t("colLastEntry")}</th>
            <th scope="col" className="py-2 pr-4 font-medium">{t("colJoined")}</th>
            <th scope="col" className="py-2 font-medium">
              <span className="sr-only">{t("colActions")}</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((m) => (
            <tr key={m.id} className="align-middle">
              <td className="py-3 pr-4">
                <div className="flex items-center gap-2 font-medium">
                  <Link href={`/admin/members/${m.id}`} className="underline-offset-4 hover:underline">
                    {fullName(m.firstName, m.lastName, t("unnamed"))}
                  </Link>
                  {m.role !== "member" && (
                    <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                      {m.role === "admin" ? t("roleAdmin") : t("roleStaff")}
                    </Badge>
                  )}
                </div>
                <div className="text-xs text-muted-foreground">{m.email ?? "—"}</div>
              </td>
              <td className="py-3 pr-4 tabular-nums text-muted-foreground">{m.phone ?? "—"}</td>
              <td className="py-3 pr-4">
                {m.displayStatus ? (
                  <div className="space-y-1">
                    <StatusBadge status={m.displayStatus} />
                    {m.cancelAtPeriodEnd && m.status !== "canceled" && (
                      <p className="text-xs text-muted-foreground">{t("endsWithPeriod")}</p>
                    )}
                    {m.displayStatus === "frozen" && m.frozenUntil && (
                      <p className="text-xs text-muted-foreground">{t("until", { date: formatDate(t.locale, m.frozenUntil) })}</p>
                    )}
                    {m.status === "paused" && (
                      <p className="text-xs text-muted-foreground">
                        {m.pauseResumesAt ? t("until", { date: formatDate(t.locale, m.pauseResumesAt) }) : t("openEnded")}
                      </p>
                    )}
                  </div>
                ) : (
                  <span className="text-xs text-muted-foreground">{t("noMembership")}</span>
                )}
              </td>
              <td className="py-3 pr-4">{m.planId ? plans.get(m.planId) : "—"}</td>
              <td className="py-3 pr-4 tabular-nums">{m.currentPeriodEnd ? formatDate(t.locale, m.currentPeriodEnd) : "—"}</td>
              <td className="py-3 pr-4 tabular-nums text-muted-foreground">
                {m.lastVisitAt ? (
                  <time dateTime={m.lastVisitAt.toISOString()}>{formatDateTime(t.locale, m.lastVisitAt)}</time>
                ) : (
                  "—"
                )}
              </td>
              <td className="py-3 pr-4 tabular-nums text-muted-foreground">{formatDate(t.locale, m.joinedAt)}</td>
              <td className="py-3">
                <div className="flex items-start justify-end gap-1">
                  <MemberActions
                    viewerRole={viewerRole}
                    userId={m.id}
                    memberName={fullName(m.firstName, m.lastName, t("unnamed"))}
                    subscriptionId={m.subscriptionId}
                    status={m.displayStatus}
                    canEnter={canEnterNow(m, now)}
                    cancelAtPeriodEnd={m.cancelAtPeriodEnd ?? false}
                  />
                  <Link
                    href={`/admin/access-logs?member=${m.id}`}
                    className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-muted-foreground")}
                    title={t("entryHistory")}
                  >
                    <History /> <span className="sr-only lg:not-sr-only">{t("entries")}</span>
                  </Link>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
