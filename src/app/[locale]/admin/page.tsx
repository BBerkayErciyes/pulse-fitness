import { privatePage } from "@/lib/site";
import { getT } from "@/i18n/server";
import { Search } from "lucide-react";
import type { Metadata } from "next";
import { Link } from "@/i18n/link";
import { Suspense } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { requireStaff } from "@/lib/admin/auth";
import { listMembers, MEMBERS_PAGE_SIZE, parsePage, parseStatusFilter } from "@/lib/admin/queries";
import { DISPLAY_STATUSES } from "@/lib/subscriptions/labels";
import { cn } from "@/lib/utils";
import { AnalyticsSection } from "./analytics-section";
import { ExportLink } from "./export-link";
import { firstParam } from "./format";
import { MembersTable } from "./members-table";
import { OverviewStats } from "./overview-stats";
import { Pagination } from "./pagination";

export const generateMetadata = async (): Promise<Metadata> => privatePage((await getT("admin"))("titleMembers"));

export default async function AdminMembersPage({ searchParams }: PageProps<"/[locale]/admin">) {
  const [t, common] = await Promise.all([getT("admin"), getT("common")]);
  const loading = common("loading");
  return (
    <>
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">{t("overview")}</h1>
        <p className="text-sm text-muted-foreground">{t("overviewHint")}</p>
      </section>

      <Suspense fallback={<StatsSkeleton label={loading} />}>
        <OverviewStats />
      </Suspense>

      <Suspense fallback={<AnalyticsSkeleton label={loading} />}>
        <AnalyticsSection />
      </Suspense>

      <Card>
        <CardHeader>
          <CardTitle>{t("members")}</CardTitle>
          <CardDescription>{t("membersHint")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Suspense fallback={<TableSkeleton label={loading} />}>
            <Members searchParams={searchParams} />
          </Suspense>
        </CardContent>
      </Card>
    </>
  );
}

async function Members({ searchParams }: Pick<PageProps<"/[locale]/admin">, "searchParams">) {
  const viewer = await requireStaff();
  const [t, statuses] = await Promise.all([getT("admin"), getT("status")]);
  const params = await searchParams;
  const query = firstParam(params.q)?.slice(0, 100) ?? null;
  const status = parseStatusFilter(firstParam(params.status));
  const page = parsePage(firstParam(params.page));

  const { rows, total } = await listMembers({ query, status, page });
  const filtered = Boolean(query || status);

  return (
    <>
      {/* Plain GET form: filters live in the URL, so views are shareable and work without JS. */}
      <form className="flex flex-col gap-2 sm:flex-row" role="search">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="q"
            type="search"
            defaultValue={query ?? ""}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchLabel")}
            className="h-9 pl-8"
          />
        </div>
        <select
          name="status"
          defaultValue={status ?? ""}
          aria-label={t("statusFilter")}
          className="h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
        >
          <option value="">{t("allStatuses")}</option>
          {DISPLAY_STATUSES.map((s) => (
            <option key={s} value={s}>
              {statuses(s)}
            </option>
          ))}
          <option value="none">{t("noMembership")}</option>
        </select>
        <Button type="submit" className="h-9">
          {t("filter")}
        </Button>
        {filtered && (
          <Link href="/admin" className={cn(buttonVariants({ variant: "ghost" }), "h-9")}>
            {t("clear")}
          </Link>
        )}
      </form>

      <div className="flex min-h-8 items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground tabular-nums">
          {t(filtered ? "recordsMatched" : "records", { count: total })}
        </p>
        {viewer.role === "admin" && <ExportLink path="/admin/export/members" params={{ q: query, status }} />}
      </div>

      <MembersTable rows={rows} viewerRole={viewer.role} />

      <Pagination
        pathname="/admin"
        params={{ q: query, status }}
        page={page}
        pageSize={MEMBERS_PAGE_SIZE}
        total={total}
      />
    </>
  );
}

function StatsSkeleton({ label }: { label: string }) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-5" aria-busy="true" aria-label={label}>
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className="h-24 rounded-xl" />
      ))}
    </div>
  );
}

function AnalyticsSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label={label}>
      <Skeleton className="h-6 w-28" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-80 rounded-xl lg:col-span-2" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </div>
  );
}

function TableSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label={label}>
      <Skeleton className="h-9 w-full" />
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
    </div>
  );
}
