import type { NextRequest } from "next/server";
import { toLocale } from "@/i18n/config";
import { translator } from "@/i18n/translator";
import { authorizeAction } from "@/lib/admin/auth";
import { EXPORT_MAX_ROWS, listMembers, parseStatusFilter } from "@/lib/admin/queries";
import { csvResponse, toCsv } from "@/lib/csv";
import { firstParam } from "../../format";

/** Admin only: staff look members up one by one, a full list is for admins. */
export async function GET(request: NextRequest, context: RouteContext<"/[locale]/admin/export/members">) {
  const admin = await authorizeAction("admin");
  if (!admin) return new Response("Forbidden", { status: 403 });

  const locale = toLocale((await context.params).locale);
  const t = translator(locale, "csv");
  const status = translator(locale, "status");
  const params = request.nextUrl.searchParams;
  const { rows } = await listMembers({
    query: firstParam(params.get("q") ?? undefined)?.slice(0, 100) ?? null,
    status: parseStatusFilter(params.get("status")),
    pageSize: EXPORT_MAX_ROWS,
  });
  console.info(`[admin] ${admin.id} exports ${rows.length} members`);
  return csvResponse(
    t("membersFile"),
    toCsv(
      [
        t("firstName"), t("lastName"), t("email"), t("phone"), t("role"), t("status"), t("plan"), t("periodEnd"),
        t("lastEntry"), t("joined"),
      ],
      rows.map((m) => [
        m.firstName,
        m.lastName,
        m.email,
        m.phone,
        m.role,
        m.displayStatus ? status(m.displayStatus) : t("noMembership"),
        m.planId,
        m.currentPeriodEnd,
        m.lastVisitAt,
        m.joinedAt,
      ]),
    ),
  );
}
