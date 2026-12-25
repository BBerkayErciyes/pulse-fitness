import { and, count, desc, eq, ilike, isNull, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { authUsers as authUsersTable } from "drizzle-orm/supabase";
import { getDb } from "@/db";
import {
  accessLogs,
  gateDevices,
  subscriptionFreezes,
  subscriptions,
  userConsents,
  users,
  webhookEvents,
} from "@/db/schema";
import { latestFreezeJoin } from "@/lib/subscriptions/freeze-query";
import { DISPLAY_STATUSES, type DisplayStatus } from "@/lib/subscriptions/labels";

// Every query here goes through Drizzle as the postgres owner (bypassing RLS),
// so callers must have passed requireStaff() (or requireAdmin()) first.

export const MEMBERS_PAGE_SIZE = 25;
export const ACCESS_LOGS_PAGE_SIZE = 50;
/** Row limit of one CSV export. */
export const EXPORT_MAX_ROWS = 10_000;
const MAX_PAGE = 100_000;

export type MemberStatusFilter = DisplayStatus | "none";
export type AccessResultFilter = "granted" | "denied";

export function parseStatusFilter(value: unknown): MemberStatusFilter | null {
  if (value === "none") return "none";
  return DISPLAY_STATUSES.find((s) => s === value) ?? null;
}

export function parseResultFilter(value: unknown): AccessResultFilter | null {
  return value === "granted" || value === "denied" ? value : null;
}

export function parsePage(value: unknown): number {
  const page = Number(value);
  // Bounded: a huge OFFSET would be an error in Postgres.
  return Number.isInteger(page) && page > 1 ? Math.min(page, MAX_PAGE) : 1;
}

// public.users and auth.users share a name, so joining both needs an alias.
const authUsers = alias(authUsersTable, "auth_users");
// Staff member who recorded a manual entry.
const actors = alias(users, "actors");

const escapeLike = (term: string) => term.replace(/[\\%_]/g, (c) => `\\${c}`);

// Start of "today" in the gym's timezone, evaluated by the database.
const startOfToday = sql`(date_trunc('day', now() AT TIME ZONE 'Europe/Istanbul') AT TIME ZONE 'Europe/Istanbul')`;

// One row per user: the live subscription if any, otherwise the most recent
// ended one — the same rule the member dashboard uses.
function currentSubscriptions() {
  const freeze = latestFreezeJoin(getDb());
  // The app's clock, because the app also sets frozen_from. With the database's
  // now(), a small clock difference shows a fresh freeze as not started.
  const now = sql`${new Date().toISOString()}::timestamptz`;
  return getDb()
    .selectDistinctOn([subscriptions.userId], {
      id: subscriptions.id,
      userId: subscriptions.userId,
      status: subscriptions.status,
      displayStatus: sql<DisplayStatus>`CASE
        WHEN ${subscriptions.status} = 'active' AND ${freeze.frozenFrom} <= ${now} AND ${now} < ${freeze.frozenUntil} THEN 'frozen'
        ELSE ${subscriptions.status}::text END`.as("display_status"),
      frozenFrom: freeze.frozenFrom,
      frozenUntil: freeze.frozenUntil,
      pastDueSince: subscriptions.pastDueSince,
      planId: subscriptions.planId,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
      pauseResumesAt: subscriptions.pauseResumesAt,
    })
    .from(subscriptions)
    .leftJoin(freeze, eq(freeze.subscriptionId, subscriptions.id))
    .orderBy(subscriptions.userId, sql`${subscriptions.status} = 'canceled'`, desc(subscriptions.createdAt))
    .as("current_sub");
}

export async function getAdminOverview() {
  const db = getDb();
  const current = currentSubscriptions();

  const [byStatus, [members], [today]] = await Promise.all([
    db.select({ status: current.displayStatus, total: count() }).from(current).groupBy(current.displayStatus),
    db.select({ total: count() }).from(users).where(eq(users.role, "member")),
    db
      .select({
        granted: count(sql`CASE WHEN ${accessLogs.granted} THEN 1 END`),
        denied: count(sql`CASE WHEN NOT ${accessLogs.granted} THEN 1 END`),
      })
      .from(accessLogs)
      .where(sql`${accessLogs.createdAt} >= ${startOfToday}`),
  ]);

  const statusCounts = Object.fromEntries(DISPLAY_STATUSES.map((s) => [s, 0])) as Record<
    DisplayStatus,
    number
  >;
  for (const row of byStatus) statusCounts[row.status] = row.total;

  return {
    totalMembers: members?.total ?? 0,
    statusCounts,
    todayGranted: today?.granted ?? 0,
    todayDenied: today?.denied ?? 0,
  };
}

export async function listMembers({
  query,
  status,
  page = 1,
  pageSize = MEMBERS_PAGE_SIZE,
  id,
}: {
  query?: string | null;
  status?: MemberStatusFilter | null;
  page?: number;
  pageSize?: number;
  /** Only this member. */
  id?: string;
}) {
  const db = getDb();
  const current = currentSubscriptions();

  const filters: (SQL | undefined)[] = [];
  if (id) filters.push(eq(users.id, id));
  if (query) {
    const pattern = `%${escapeLike(query)}%`;
    filters.push(
      or(
        ilike(users.firstName, pattern),
        ilike(users.lastName, pattern),
        ilike(sql`${users.firstName} || ' ' || ${users.lastName}`, pattern),
        ilike(authUsers.email, pattern),
        ilike(users.phone, pattern),
      ),
    );
  }
  if (status === "none") filters.push(isNull(current.status));
  else if (status) filters.push(eq(current.displayStatus, status));
  const where = and(...filters);

  const base = db
    .select({
      id: users.id,
      firstName: users.firstName,
      lastName: users.lastName,
      email: authUsers.email,
      phone: users.phone,
      role: users.role,
      joinedAt: users.createdAt,
      subscriptionId: current.id,
      status: current.status,
      displayStatus: current.displayStatus,
      frozenFrom: current.frozenFrom,
      frozenUntil: current.frozenUntil,
      pastDueSince: current.pastDueSince,
      planId: current.planId,
      currentPeriodEnd: current.currentPeriodEnd,
      cancelAtPeriodEnd: current.cancelAtPeriodEnd,
      pauseResumesAt: current.pauseResumesAt,
      // Served by access_logs_user_id_created_at_idx.
      lastVisitAt: sql<Date | null>`(
        SELECT max(${accessLogs.createdAt}) FROM ${accessLogs}
        WHERE ${accessLogs.userId} = ${users.id} AND ${accessLogs.granted}
      )`.mapWith((v: string | null) => (v === null ? null : new Date(v))),
    })
    .from(users)
    .innerJoin(authUsers, eq(authUsers.id, users.id))
    .leftJoin(current, eq(current.userId, users.id));

  const [rows, [total]] = await Promise.all([
    base
      .where(where)
      .orderBy(desc(users.createdAt), users.id)
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db
      .select({ total: count() })
      .from(users)
      .innerJoin(authUsers, eq(authUsers.id, users.id))
      .leftJoin(current, eq(current.userId, users.id))
      .where(where),
  ]);

  return { rows, total: total?.total ?? 0 };
}

export async function listAccessLogs({
  result,
  userId,
  page = 1,
  pageSize = ACCESS_LOGS_PAGE_SIZE,
}: {
  result: AccessResultFilter | null;
  userId: string | null;
  page?: number;
  pageSize?: number;
}) {
  const db = getDb();
  const where = and(
    result ? eq(accessLogs.granted, result === "granted") : undefined,
    userId ? eq(accessLogs.userId, userId) : undefined,
  );

  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: accessLogs.id,
        createdAt: accessLogs.createdAt,
        granted: accessLogs.granted,
        reason: accessLogs.reason,
        gateId: accessLogs.gateId,
        note: accessLogs.note,
        actorFirstName: actors.firstName,
        actorLastName: actors.lastName,
        userId: accessLogs.userId,
        firstName: users.firstName,
        lastName: users.lastName,
        email: authUsers.email,
      })
      .from(accessLogs)
      .leftJoin(users, eq(users.id, accessLogs.userId))
      .leftJoin(authUsers, eq(authUsers.id, accessLogs.userId))
      .leftJoin(actors, eq(actors.id, accessLogs.actorId))
      .where(where)
      .orderBy(desc(accessLogs.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ total: count() }).from(accessLogs).where(where),
  ]);

  return { rows, total: total?.total ?? 0 };
}

/** Name for the "filtered by member" chip on the access log view. */
export async function getMemberName(userId: string) {
  const [row] = await getDb()
    .select({ firstName: users.firstName, lastName: users.lastName })
    .from(users)
    .where(eq(users.id, userId));
  return row ? `${row.firstName} ${row.lastName}`.trim() || "İsimsiz üye" : null;
}

/** Everything on the member page besides the row itself. */
export async function getMemberHistory(userId: string) {
  const db = getDb();
  const [subscriptionRows, freezeRows, consentRows] = await Promise.all([
    db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).orderBy(desc(subscriptions.createdAt)),
    db
      .select({
        id: subscriptionFreezes.id,
        frozenFrom: subscriptionFreezes.frozenFrom,
        frozenUntil: subscriptionFreezes.frozenUntil,
        requestedDays: subscriptionFreezes.requestedDays,
        byAdmin: sql<boolean>`${subscriptionFreezes.createdBy} IS NOT NULL`,
      })
      .from(subscriptionFreezes)
      .where(and(eq(subscriptionFreezes.userId, userId), eq(subscriptionFreezes.status, "applied")))
      .orderBy(desc(subscriptionFreezes.frozenFrom)),
    db
      .select({ document: userConsents.document, version: userConsents.version, acceptedAt: userConsents.acceptedAt })
      .from(userConsents)
      .where(eq(userConsents.userId, userId))
      .orderBy(desc(userConsents.acceptedAt)),
  ]);
  return { subscriptions: subscriptionRows, freezes: freezeRows, consents: consentRows };
}

/** Events that need a person: they failed for a reason a retry by Stripe cannot fix. */
export async function listFailedEvents() {
  return getDb()
    .select({
      id: webhookEvents.id,
      eventId: webhookEvents.eventId,
      type: webhookEvents.type,
      error: webhookEvents.error,
      attempts: webhookEvents.attempts,
      createdAt: webhookEvents.createdAt,
    })
    .from(webhookEvents)
    .where(eq(webhookEvents.status, "failed"))
    .orderBy(desc(webhookEvents.createdAt))
    .limit(100);
}

export async function listGateDevices() {
  return getDb()
    .select({
      id: gateDevices.id,
      name: gateDevices.name,
      createdAt: gateDevices.createdAt,
      lastSeenAt: gateDevices.lastSeenAt,
      revokedAt: gateDevices.revokedAt,
    })
    .from(gateDevices)
    .orderBy(sql`${gateDevices.revokedAt} IS NOT NULL`, desc(gateDevices.createdAt));
}

export type AdminMemberRow = Awaited<ReturnType<typeof listMembers>>["rows"][number];
export type AdminAccessLogRow = Awaited<ReturnType<typeof listAccessLogs>>["rows"][number];
