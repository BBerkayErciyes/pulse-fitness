import { getT } from "@/i18n/server";
import { formatNumber } from "@/i18n/format";
import { localePath } from "@/i18n/config";
import { Download } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { EXPORT_MAX_ROWS } from "@/lib/admin/queries";

/** Downloads the current filter as CSV. A plain link: next/link would prefetch it. */
export async function ExportLink({ path, params }: { path: string; params: Record<string, string | null> }) {
  const t = await getT("admin");
  const search = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (v ? [[k, v]] : [])));
  return (
    <a
      href={localePath(t.locale, `${path}?${search}`)}
      download
      className={buttonVariants({ variant: "outline", size: "sm" })}
      title={t("exportLimit", { max: formatNumber(t.locale, EXPORT_MAX_ROWS) })}
    >
      <Download /> {t("exportCsv")}
    </a>
  );
}
