import { and, count, desc, eq, gte, isNotNull, sql, sum, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { db, schema } from "../db";
import type { AssignmentStatus, AssignmentType } from "../db/schema";
import type { EmployeeProfile } from "../domain";
import { isValidTimeZone, zonedParts, zonedTimeToUtc } from "../schedule";
import { getEmployee } from "../settings";

export const PERFORMANCE_RANGES = [7, 30, 90] as const;
export type PerformanceRange = (typeof PERFORMANCE_RANGES)[number];

export type OutputKind = "posts" | "designs" | "videos" | "documents";
export type DailyPoint = { date: string } & Record<OutputKind, number> & { spend: number };

export type PerformanceReport = {
  range: PerformanceRange;
  timezone: string;
  from: string;
  to: string;
  made: Record<OutputKind, number> & { total: number };
  published: number;
  hoursSaved: number;
  quality: {
    handedIn: number;
    reviewed: number;
    approved: number;
    approvedFirstTime: number;
    firstTimeRate: number | null;
    avgRevisions: number | null;
    withDue: number;
    onTime: number;
    onTimeRate: number | null;
    avgTurnaroundHours: number | null;
  };
  cost: {
    total: number;
    salaryBenchmark: number;
    byProvider: { key: string; cost: number }[];
    byPurpose: { key: string; cost: number }[];
  };
  daily: DailyPoint[];
  funnel: { key: "assigned" | "handed_in" | "approved" | "first_time"; value: number }[];
  mix: { type: AssignmentType; count: number }[];
  recentHandIns: { id: string; number: number; title: string; type: AssignmentType; status: AssignmentStatus; revisions: number; handedInAt: string }[];
  feedback: { id: string; assignmentId: string; number: number; title: string; body: string; createdAt: string }[];
  preferences: { total: number; learned: number };
};

const DAYS_PER_MONTH = 30.4375;

const pad = (n: number) => String(n).padStart(2, "0");

/** The first instant of the range: local midnight `days - 1` days before today, in `timeZone`. */
export function rangeStart(days: number, timeZone: string, now = new Date()): Date {
  const p = zonedParts(now, timeZone);
  return zonedTimeToUtc(p.year, p.month, p.day - (days - 1), 0, 0, timeZone);
}

/** Calendar day keys (YYYY-MM-DD, local to `timeZone`) ending today, oldest first. */
export function dayKeys(days: number, timeZone: string, now = new Date()): string[] {
  const p = zonedParts(now, timeZone);
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(Date.UTC(p.year, p.month - 1, p.day - (days - 1 - i)));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  });
}

export function ratio(part: number, whole: number): number | null {
  return whole > 0 ? part / whole : null;
}

export function estimateHoursSaved(made: Record<OutputKind, number>, employee: Pick<EmployeeProfile, "minutesPerPost" | "minutesPerDesign" | "minutesPerVideo">) {
  const minutes = (made.posts + made.documents) * employee.minutesPerPost + made.designs * employee.minutesPerDesign + made.videos * employee.minutesPerVideo;
  return Math.round((minutes / 60) * 10) / 10;
}

export function proratedSalary(monthlySalary: number, days: number) {
  return Math.round(((monthlySalary * days) / DAYS_PER_MONTH) * 100) / 100;
}

/** "assignment:posts" → "assignment"; spend is grouped by the purpose family. */
export function purposeFamily(purpose: string) {
  return purpose.split(":")[0] || "other";
}

export function foldCosts(rows: { key: string; cost: number }[]) {
  const totals = new Map<string, number>();
  for (const row of rows) totals.set(row.key, (totals.get(row.key) ?? 0) + row.cost);
  return [...totals].map(([key, cost]) => ({ key, cost })).sort((a, b) => b.cost - a.cost);
}

const localDay = (column: PgColumn | SQL, tz: string) => sql<string>`to_char(${column} at time zone ${tz}, 'YYYY-MM-DD')`;

async function countByDay(table: typeof schema.posts | typeof schema.designs | typeof schema.videos, workspaceId: string, from: Date, tz: string) {
  return db
    .select({ day: localDay(table.createdAt, tz), n: count() })
    .from(table)
    .where(and(eq(table.workspaceId, workspaceId), eq(table.createdBy, "riavelon"), gte(table.createdAt, from)))
    .groupBy(sql`1`);
}

export async function getPerformance(workspaceId: string, range: PerformanceRange, now = new Date()): Promise<PerformanceReport> {
  const employee = await getEmployee(workspaceId);
  const tz = isValidTimeZone(employee.timezone) ? employee.timezone : "UTC";
  const from = rangeStart(range, tz, now);
  const a = schema.assignments;
  const e = schema.assignmentEvents;
  const u = schema.aiUsage;
  const isDocument = and(eq(e.workspaceId, workspaceId), eq(e.actor, "riavelon"), eq(e.kind, "log"), sql`jsonb_exists(${e.data}, 'document')`, gte(e.createdAt, from));

  const [posts, designs, videos, documents, spendDaily, spendRows, published, handedIn, created, recent, feedback, prefs] = await Promise.all([
    countByDay(schema.posts, workspaceId, from, tz),
    countByDay(schema.designs, workspaceId, from, tz),
    countByDay(schema.videos, workspaceId, from, tz),
    db.select({ day: localDay(e.createdAt, tz), n: count() }).from(e).where(isDocument).groupBy(sql`1`),
    db
      .select({ day: localDay(u.createdAt, tz), cost: sum(u.costUsd) })
      .from(u)
      .where(and(eq(u.workspaceId, workspaceId), gte(u.createdAt, from)))
      .groupBy(sql`1`),
    db
      .select({ provider: u.provider, purpose: u.purpose, cost: sum(u.costUsd) })
      .from(u)
      .where(and(eq(u.workspaceId, workspaceId), gte(u.createdAt, from)))
      .groupBy(u.provider, u.purpose),
    db
      .select({ n: count() })
      .from(schema.posts)
      .where(and(eq(schema.posts.workspaceId, workspaceId), eq(schema.posts.status, "published"), gte(schema.posts.publishedAt, from))),
    db
      .select({ status: a.status, revisions: a.revisions, dueAt: a.dueAt, createdAt: a.createdAt, handedInAt: a.handedInAt })
      .from(a)
      .where(and(eq(a.workspaceId, workspaceId), isNotNull(a.handedInAt), gte(a.handedInAt, from))),
    db
      .select({ type: a.type, status: a.status, revisions: a.revisions, handedInAt: a.handedInAt })
      .from(a)
      .where(and(eq(a.workspaceId, workspaceId), gte(a.createdAt, from))),
    db
      .select({ id: a.id, number: a.number, title: a.title, type: a.type, status: a.status, revisions: a.revisions, handedInAt: a.handedInAt })
      .from(a)
      .where(and(eq(a.workspaceId, workspaceId), isNotNull(a.handedInAt), gte(a.handedInAt, from)))
      .orderBy(desc(a.handedInAt))
      .limit(8),
    db
      .select({ id: e.id, assignmentId: e.assignmentId, number: a.number, title: a.title, body: e.body, createdAt: e.createdAt })
      .from(e)
      .innerJoin(a, eq(a.id, e.assignmentId))
      .where(and(eq(e.workspaceId, workspaceId), eq(e.kind, "changes_requested"), gte(e.createdAt, from)))
      .orderBy(desc(e.createdAt))
      .limit(6),
    db
      .select({ total: count(), learned: sql<number>`count(*) filter (where ${schema.preferences.createdAt} >= ${from.toISOString()})`.mapWith(Number) })
      .from(schema.preferences)
      .where(eq(schema.preferences.workspaceId, workspaceId)),
  ]);

  const keys = dayKeys(range, tz, now);
  const index = new Map(keys.map((k, i) => [k, i]));
  const daily: DailyPoint[] = keys.map((date) => ({ date, posts: 0, designs: 0, videos: 0, documents: 0, spend: 0 }));
  const fill = (rows: { day: string; n: number }[], kind: OutputKind) => {
    for (const row of rows) {
      const i = index.get(row.day);
      if (i !== undefined) daily[i][kind] += Number(row.n);
    }
  };
  fill(posts, "posts");
  fill(designs, "designs");
  fill(videos, "videos");
  fill(documents, "documents");
  for (const row of spendDaily) {
    const i = index.get(row.day);
    if (i !== undefined) daily[i].spend += Number(row.cost ?? 0);
  }

  const made = {
    posts: daily.reduce((s, d) => s + d.posts, 0),
    designs: daily.reduce((s, d) => s + d.designs, 0),
    videos: daily.reduce((s, d) => s + d.videos, 0),
    documents: daily.reduce((s, d) => s + d.documents, 0),
  };

  const approvedRows = handedIn.filter((r) => r.status === "done");
  const reviewed = handedIn.filter((r) => r.status === "done" || r.revisions > 0);
  const firstTime = approvedRows.filter((r) => r.revisions === 0);
  const withDue = handedIn.filter((r) => r.dueAt);
  const onTime = withDue.filter((r) => r.handedInAt! <= r.dueAt!);
  const turnaround = handedIn.map((r) => r.handedInAt!.getTime() - r.createdAt.getTime());

  const costRows = spendRows.map((r) => ({ provider: r.provider, purpose: r.purpose, cost: Number(r.cost ?? 0) }));
  const total = costRows.reduce((s, r) => s + r.cost, 0);

  const mixCounts = new Map<AssignmentType, number>();
  for (const row of created) mixCounts.set(row.type, (mixCounts.get(row.type) ?? 0) + 1);

  return {
    range,
    timezone: tz,
    from: from.toISOString(),
    to: now.toISOString(),
    made: { ...made, total: made.posts + made.designs + made.videos + made.documents },
    published: published[0]?.n ?? 0,
    hoursSaved: estimateHoursSaved(made, employee),
    quality: {
      handedIn: handedIn.length,
      reviewed: reviewed.length,
      approved: approvedRows.length,
      approvedFirstTime: firstTime.length,
      firstTimeRate: ratio(firstTime.length, reviewed.length),
      avgRevisions: approvedRows.length ? approvedRows.reduce((s, r) => s + r.revisions, 0) / approvedRows.length : null,
      withDue: withDue.length,
      onTime: onTime.length,
      onTimeRate: ratio(onTime.length, withDue.length),
      avgTurnaroundHours: turnaround.length ? turnaround.reduce((s, ms) => s + ms, 0) / turnaround.length / 3_600_000 : null,
    },
    cost: {
      total,
      salaryBenchmark: proratedSalary(employee.monthlySalary, range),
      byProvider: foldCosts(costRows.map((r) => ({ key: r.provider, cost: r.cost }))),
      byPurpose: foldCosts(costRows.map((r) => ({ key: purposeFamily(r.purpose), cost: r.cost }))),
    },
    daily,
    funnel: [
      { key: "assigned", value: created.length },
      { key: "handed_in", value: created.filter((r) => r.handedInAt).length },
      { key: "approved", value: created.filter((r) => r.status === "done").length },
      { key: "first_time", value: created.filter((r) => r.status === "done" && r.revisions === 0).length },
    ],
    mix: [...mixCounts].map(([type, n]) => ({ type, count: n })).sort((x, y) => y.count - x.count),
    recentHandIns: recent.map((r) => ({ ...r, handedInAt: r.handedInAt!.toISOString() })),
    feedback: feedback.map((f) => ({ ...f, createdAt: f.createdAt.toISOString() })),
    preferences: { total: prefs[0]?.total ?? 0, learned: prefs[0]?.learned ?? 0 },
  };
}

