import type { NextRequest } from "next/server";
import { authorizeAction } from "@/lib/admin/auth";
import { EXPORT_MAX_ROWS, listMembers, parseStatusFilter } from "@/lib/admin/queries";
import { csvResponse, toCsv } from "@/lib/csv";
import { STATUS_LABELS } from "@/lib/subscriptions/labels";
import { firstParam } from "../../format";

/** Admin only: staff look members up one by one, a full list is for admins. */
export async function GET(request: NextRequest) {
  const admin = await authorizeAction("admin");
  if (!admin) return new Response("Forbidden", { status: 403 });

  const params = request.nextUrl.searchParams;
  const { rows } = await listMembers({
    query: firstParam(params.get("q") ?? undefined)?.slice(0, 100) ?? null,
    status: parseStatusFilter(params.get("status")),
    pageSize: EXPORT_MAX_ROWS,
  });
  console.info(`[admin] ${admin.id} exports ${rows.length} members`);
  return csvResponse(
    "uyeler.csv",
    toCsv(
      ["Ad", "Soyad", "E-posta", "Telefon", "Rol", "Durum", "Paket", "Dönem sonu", "Son giriş", "Kayıt"],
      rows.map((m) => [
        m.firstName,
        m.lastName,
        m.email,
        m.phone,
        m.role,
        m.displayStatus ? STATUS_LABELS[m.displayStatus] : "Üyelik yok",
        m.planId,
        m.currentPeriodEnd,
        m.lastVisitAt,
        m.joinedAt,
      ]),
    ),
  );
}
