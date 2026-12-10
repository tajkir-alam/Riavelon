import "server-only";
import { and, asc, desc, eq, gte, inArray, isNull, lt } from "@riavelon/core/db/orm";
import { db, schema } from "@riavelon/core/db";
import type { EmployeeProfile } from "@riavelon/core/domain";
import { monthSpend } from "@riavelon/core/repos/usage";
import { zonedParts, zonedTimeToUtc } from "@riavelon/core/schedule";
import { getSetting, getTools } from "@riavelon/core/settings";

export async function loadDesk(workspaceId: string, employee: EmployeeProfile) {
  const a = schema.assignments;
  const p = schema.posts;
  const tz = employee.timezone;
  const today = zonedParts(new Date(), tz);
  const monday = today.day - ((today.weekday + 6) % 7);
  const dayStart = (offset: number) => zonedTimeToUtc(today.year, today.month, monday + offset, 0, 0, tz);
  const weekStart = dayStart(0);
  const weekEnd = dayStart(7);

  const [open, weekPosts, failedPosts, report, problems, shippedPosts, approvedThisWeek, spend, tools, onboarding, total] = await Promise.all([
    db.query.assignments.findMany({ where: and(eq(a.workspaceId, workspaceId), inArray(a.status, ["todo", "in_progress", "waiting", "review"])), orderBy: desc(a.updatedAt), limit: 60 }),
    db.query.posts.findMany({ where: and(eq(p.workspaceId, workspaceId), gte(p.scheduledAt, weekStart), lt(p.scheduledAt, weekEnd)), orderBy: asc(p.scheduledAt), limit: 120 }),
    db.query.posts.findMany({ where: and(eq(p.workspaceId, workspaceId), eq(p.status, "failed")), orderBy: desc(p.updatedAt), limit: 5 }),
    db.query.inboxItems.findFirst({ where: and(eq(schema.inboxItems.workspaceId, workspaceId), eq(schema.inboxItems.kind, "report")), orderBy: desc(schema.inboxItems.createdAt) }),
    db.query.inboxItems.findMany({
      where: and(eq(schema.inboxItems.workspaceId, workspaceId), inArray(schema.inboxItems.kind, ["budget"]), isNull(schema.inboxItems.resolvedAt), isNull(schema.inboxItems.readAt)),
      limit: 3,
    }),
    db.$count(p, and(eq(p.workspaceId, workspaceId), eq(p.status, "published"), gte(p.publishedAt, weekStart))),
    db.query.assignments.findMany({ where: and(eq(a.workspaceId, workspaceId), eq(a.status, "done"), gte(a.completedAt, weekStart)), columns: { deliverables: true, revisions: true } }),
    monthSpend(workspaceId),
    getTools(workspaceId),
    getSetting(workspaceId, "onboarding"),
    db.$count(a, eq(a.workspaceId, workspaceId)),
  ]);

  const deliverablesThisWeek = approvedThisWeek.flatMap((x) => x.deliverables);
  const minutes = deliverablesThisWeek.reduce(
    (sum, d) => sum + (d.kind === "design" ? employee.minutesPerDesign : d.kind === "video" ? employee.minutesPerVideo : employee.minutesPerPost),
    0,
  );

  const days = Array.from({ length: 7 }, (_, i) => {
    const start = dayStart(i);
    const end = dayStart(i + 1);
    return { date: start, posts: weekPosts.filter((x) => x.scheduledAt! >= start && x.scheduledAt! < end) };
  });

  return {
    review: open.filter((x) => x.status === "review"),
    waiting: open.filter((x) => x.status === "waiting"),
    active: open.filter((x) => x.status === "in_progress" || x.status === "todo"),
    failedPosts,
    problems,
    report,
    days,
    stats: {
      shipped: shippedPosts + deliverablesThisWeek.filter((d) => d.kind !== "post").length,
      approvedFirstTime: approvedThisWeek.filter((x) => x.revisions === 0).length,
      approved: approvedThisWeek.length,
      hoursSaved: Math.round((minutes / 60) * 10) / 10,
      spend,
      budget: tools.monthlyBudgetUsd,
    },
    starters: total === 0 ? onboarding.starters : [],
  };
}
