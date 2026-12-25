import { evaluateAccess } from "@/lib/access/rules";
import type { AdminMemberRow } from "@/lib/admin/queries";
import { toFreezeWindow } from "@/lib/subscriptions/freeze-query";

export const requestTime = () => new Date();

export function canEnterNow(m: AdminMemberRow, now: Date) {
  if (!m.status || !m.currentPeriodEnd) return false;
  return evaluateAccess(
    {
      status: m.status,
      currentPeriodEnd: m.currentPeriodEnd,
      cancelAtPeriodEnd: m.cancelAtPeriodEnd ?? false,
      pastDueSince: m.pastDueSince,
      freeze: toFreezeWindow(m),
    },
    now,
  ).allowed;
}

