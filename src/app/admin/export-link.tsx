import { Download } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { EXPORT_MAX_ROWS } from "@/lib/admin/queries";

/** Downloads the current filter as CSV. A plain link: next/link would prefetch it. */
export function ExportLink({ path, params }: { path: string; params: Record<string, string | null> }) {
  const search = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (v ? [[k, v]] : [])));
  return (
    <a
      href={`${path}?${search}`}
      download
      className={buttonVariants({ variant: "outline", size: "sm" })}
      title={`En yeni ${EXPORT_MAX_ROWS.toLocaleString("tr-TR")} kayda kadar`}
    >
      <Download /> CSV indir
    </a>
  );
}
