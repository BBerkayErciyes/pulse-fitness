import type { NextRequest } from "next/server";
import { authorizeAction } from "@/lib/admin/auth";
import { EXPORT_MAX_ROWS, listAccessLogs, parseResultFilter } from "@/lib/admin/queries";
import { csvResponse, toCsv } from "@/lib/csv";
import { ADMIN_ACCESS_REASON_LABELS } from "@/lib/subscriptions/labels";
import { isUuid } from "@/lib/uuid";

export async function GET(request: NextRequest) {
  const admin = await authorizeAction("admin");
  if (!admin) return new Response("Forbidden", { status: 403 });

  const params = request.nextUrl.searchParams;
  const member = params.get("member");
  const { rows } = await listAccessLogs({
    result: parseResultFilter(params.get("result")),
    userId: isUuid(member) ? member : null,
    pageSize: EXPORT_MAX_ROWS,
  });
  console.info(`[admin] ${admin.id} exports ${rows.length} access logs`);
  return csvResponse(
    "gecis-kayitlari.csv",
    toCsv(
      ["Zaman", "Ad", "Soyad", "E-posta", "Sonuç", "Neden", "Turnike", "Görevli", "Not"],
      rows.map((l) => [
        l.createdAt,
        l.firstName,
        l.lastName,
        l.email,
        l.granted ? "Giriş" : "Ret",
        l.reason && (ADMIN_ACCESS_REASON_LABELS[l.reason] ?? l.reason),
        l.gateId,
        l.actorFirstName && `${l.actorFirstName} ${l.actorLastName}`,
        l.note,
      ]),
    ),
  );
}
