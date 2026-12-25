import { getT } from "@/i18n/server";
import { Badge } from "@/components/ui/badge";
import type { DisplayStatus } from "@/lib/subscriptions/labels";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<DisplayStatus, string> = {
  active: "bg-success/15 text-success",
  past_due: "bg-warning/20 text-warning",
  frozen: "bg-info/15 text-info",
  paused: "bg-muted text-muted-foreground",
  canceled: "bg-destructive/10 text-destructive",
};

export async function StatusBadge({ status }: { status: DisplayStatus }) {
  const t = await getT("status");
  return (
    <Badge className={cn("gap-1.5 font-medium", STATUS_STYLES[status])}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {t(status)}
    </Badge>
  );
}
