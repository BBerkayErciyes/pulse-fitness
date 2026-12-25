import { privatePage } from "@/lib/site";
import type { Key } from "@/i18n/translate";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import { CheckCircle2, DoorOpen, X, XCircle } from "lucide-react";
import type { Metadata } from "next";
import { Link } from "@/i18n/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireStaff } from "@/lib/admin/auth";
import {
  ACCESS_LOGS_PAGE_SIZE,
  getMemberName,
  listAccessLogs,
  parsePage,
  parseResultFilter,
  type AccessResultFilter,
} from "@/lib/admin/queries";
import { isUuid } from "@/lib/uuid";
import { cn } from "@/lib/utils";
import { ExportLink } from "../export-link";
import { firstParam, fullName } from "../format";
import { Pagination } from "../pagination";

export const generateMetadata = async (): Promise<Metadata> => privatePage((await getT("admin"))("titleEntries"));

const RESULT_TABS: { value: AccessResultFilter | null; label: Key<"admin"> }[] = [
  { value: null, label: "all" },
  { value: "granted", label: "granted" },
  { value: "denied", label: "denied" },
];

export default async function AccessLogsPage({ searchParams }: PageProps<"/[locale]/admin/access-logs">) {
  const [t, common] = await Promise.all([getT("admin"), getT("common")]);
  return (
    <>
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">{t("entryLog")}</h1>
        <p className="text-sm text-muted-foreground">{t("entryLogHint")}</p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>{t("gateHistory")}</CardTitle>
          <CardDescription>{t("istanbulTime")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Suspense fallback={<LogsSkeleton label={common("loading")} />}>
            <AccessLogs searchParams={searchParams} />
          </Suspense>
        </CardContent>
      </Card>
    </>
  );
}

async function AccessLogs({ searchParams }: Pick<PageProps<"/[locale]/admin/access-logs">, "searchParams">) {
  const viewer = await requireStaff("/admin/access-logs");
  const [t, reasons] = await Promise.all([getT("admin"), getT("adminReasons")]);
  const params = await searchParams;
  const result = parseResultFilter(firstParam(params.result));
  const member = firstParam(params.member);
  const userId = isUuid(member) ? member : null;
  const page = parsePage(firstParam(params.page));

  const [{ rows, total }, memberName] = await Promise.all([
    listAccessLogs({ result, userId, page }),
    userId ? getMemberName(userId) : null,
  ]);

  const tabHref = (value: AccessResultFilter | null) => {
    const search = new URLSearchParams();
    if (value) search.set("result", value);
    if (userId) search.set("member", userId);
    const qs = search.toString();
    return qs ? `/admin/access-logs?${qs}` : "/admin/access-logs";
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label={t("resultFilter")} className="inline-flex rounded-lg bg-muted p-0.5">
          {RESULT_TABS.map(({ value, label }) => (
            <Link
              key={label}
              href={tabHref(value)}
              aria-current={result === value ? "page" : undefined}
              className={cn(
                "rounded-md px-3 py-1 text-sm font-medium transition-colors",
                result === value ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t(label)}
            </Link>
          ))}
        </div>
        {userId && (
          <Link
            href={result ? `/admin/access-logs?result=${result}` : "/admin/access-logs"}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")}
            title={t("removeMemberFilter")}
          >
            {t("memberChip", { name: memberName === null ? t("deletedMember") : memberName || t("unnamed") })} <X />
          </Link>
        )}
        <p className="ml-auto text-sm text-muted-foreground tabular-nums">{t("records", { count: total })}</p>
        {viewer.role === "admin" && (
          <ExportLink path="/admin/export/access-logs" params={{ result, member: userId }} />
        )}
      </div>

      {rows.length === 0 ? (
        <p className="rounded-lg bg-muted p-6 text-center text-sm text-muted-foreground">{t("noRecords")}</p>
      ) : (
        <div className="relative -mx-4 overflow-x-auto px-4">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="border-b text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">{t("colTime")}</th>
                <th scope="col" className="py-2 pr-4 font-medium">{t("colMember")}</th>
                <th scope="col" className="py-2 pr-4 font-medium">{t("colResult")}</th>
                <th scope="col" className="py-2 font-medium">{t("colGate")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 pr-4 whitespace-nowrap tabular-nums">
                    <time dateTime={log.createdAt.toISOString()}>{formatDateTime(t.locale, log.createdAt)}</time>
                  </td>
                  <td className="py-2.5 pr-4">
                    {log.userId ? (
                      <Link
                        href={`/admin/members/${log.userId}`}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {log.firstName === null ? t("deletedMember") : fullName(log.firstName, log.lastName, t("unnamed"))}
                      </Link>
                    ) : (
                      // Token could not be read (expired / forged), so no member is known.
                      <span className="text-muted-foreground">{t("unknown")}</span>
                    )}
                    {log.email && <div className="text-xs text-muted-foreground">{log.email}</div>}
                  </td>
                  <td className="py-2.5 pr-4">
                    {log.granted && log.reason === "manual_bypass" ? (
                      <div>
                        <span className="inline-flex items-center gap-1.5 text-success">
                          <DoorOpen className="size-4" /> {t("manualEntry")}
                        </span>
                        <div className="text-xs text-muted-foreground">
                          {log.actorFirstName !== null ? fullName(log.actorFirstName, log.actorLastName, t("unnamed")) : t("deletedStaff")}
                          {log.note && ` · ${log.note}`}
                        </div>
                      </div>
                    ) : log.granted ? (
                      <span className="inline-flex items-center gap-1.5 text-success">
                        <CheckCircle2 className="size-4" /> {t("granted")}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-destructive">
                        <XCircle className="size-4" />
                        {reasons.find(log.reason) ?? log.reason ?? t("denied")}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 font-mono text-xs text-muted-foreground">{log.gateId ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination
        pathname="/admin/access-logs"
        params={{ result, member: userId }}
        page={page}
        pageSize={ACCESS_LOGS_PAGE_SIZE}
        total={total}
      />
    </>
  );
}

function LogsSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label={label}>
      <Skeleton className="h-8 w-72" />
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  );
}
