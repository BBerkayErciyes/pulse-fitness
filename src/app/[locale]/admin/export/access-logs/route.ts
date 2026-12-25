import type { NextRequest } from "next/server";
import { toLocale } from "@/i18n/config";
import { translator } from "@/i18n/translator";
import { authorizeAction } from "@/lib/admin/auth";
import { EXPORT_MAX_ROWS, listAccessLogs, parseResultFilter } from "@/lib/admin/queries";
import { csvResponse, toCsv } from "@/lib/csv";
import { isUuid } from "@/lib/uuid";

export async function GET(request: NextRequest, context: RouteContext<"/[locale]/admin/export/access-logs">) {
  const admin = await authorizeAction("admin");
  if (!admin) return new Response("Forbidden", { status: 403 });

  const locale = toLocale((await context.params).locale);
  const t = translator(locale, "csv");
  const reasons = translator(locale, "adminReasons");
  const params = request.nextUrl.searchParams;
  const member = params.get("member");
  const { rows } = await listAccessLogs({
    result: parseResultFilter(params.get("result")),
    userId: isUuid(member) ? member : null,
    pageSize: EXPORT_MAX_ROWS,
  });
  console.info(`[admin] ${admin.id} exports ${rows.length} access logs`);
  return csvResponse(
    t("entriesFile"),
    toCsv(
      [
        t("time"), t("firstName"), t("lastName"), t("email"), t("result"), t("reason"), t("gate"), t("staff"), t("note"),
      ],
      rows.map((l) => [
        l.createdAt,
        l.firstName,
        l.lastName,
        l.email,
        l.granted ? t("granted") : t("denied"),
        reasons.find(l.reason) ?? l.reason,
        l.gateId,
        l.actorFirstName && `${l.actorFirstName} ${l.actorLastName}`,
        l.note,
      ]),
    ),
  );
}
