import { getT } from "@/i18n/server";
import { formatVisitTime } from "@/i18n/format";
import { CheckCircle2, XCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { MemberDashboard } from "@/lib/subscriptions/dashboard";

export async function RecentVisits({ visits }: { visits: MemberDashboard["recentVisits"] }) {
  const [t, reasons] = await Promise.all([getT("member"), getT("accessReasons")]);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("visitsTitle")}</CardTitle>
        <CardDescription>{t("visitsHint")}</CardDescription>
      </CardHeader>
      <CardContent>
        {visits.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noVisits")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {visits.map((visit) => (
              <li key={visit.id} className="flex items-center gap-3 py-2.5 text-sm first:pt-0 last:pb-0">
                {visit.granted ? (
                  <CheckCircle2 className="size-4 shrink-0 text-success" aria-label={t("entered")} />
                ) : (
                  <XCircle className="size-4 shrink-0 text-destructive" aria-label={t("denied")} />
                )}
                <span className="flex-1">
                  {visit.granted
                    ? visit.reason === "manual_bypass"
                      ? t("enteredByStaff")
                      : t("entered")
                    : (reasons.find(visit.reason) ?? t("denied"))}
                </span>
                <time className="text-xs text-muted-foreground tabular-nums" dateTime={visit.createdAt.toISOString()}>
                  {formatVisitTime(t.locale, visit.createdAt)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
