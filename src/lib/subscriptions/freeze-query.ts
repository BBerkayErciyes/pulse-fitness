import { desc, eq } from "drizzle-orm";
import type { DbOrTx } from "@/db";
import { subscriptionFreezes } from "@/db/schema";
import type { FreezeWindow } from "./freeze-rules";

/** Subquery with the latest applied freeze of each subscription, for LEFT JOINs. */
export const latestFreezeJoin = (db: DbOrTx) =>
  db
    .selectDistinctOn([subscriptionFreezes.subscriptionId], {
      subscriptionId: subscriptionFreezes.subscriptionId,
      frozenFrom: subscriptionFreezes.frozenFrom,
      frozenUntil: subscriptionFreezes.frozenUntil,
    })
    .from(subscriptionFreezes)
    .where(eq(subscriptionFreezes.status, "applied"))
    .orderBy(subscriptionFreezes.subscriptionId, desc(subscriptionFreezes.frozenFrom))
    .as("latest_freeze");

export const toFreezeWindow = (row: { frozenFrom: Date | null; frozenUntil: Date | null }): FreezeWindow | null =>
  row.frozenFrom && row.frozenUntil ? { frozenFrom: row.frozenFrom, frozenUntil: row.frozenUntil } : null;
