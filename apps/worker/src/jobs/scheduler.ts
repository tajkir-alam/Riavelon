import { isNotNull } from "@riavelon/core/db/orm";
import { db, schema } from "@riavelon/core/db";
import { logger } from "@riavelon/core/logger";
import { enqueue, JOBS } from "@riavelon/core/queue";
import { duePosts } from "@riavelon/core/repos/posts";
import { claimScheduledRun, dueResponsibilities, fireResponsibility } from "@riavelon/core/repos/responsibilities";
import { zonedParts } from "@riavelon/core/schedule";
import { getEmployee, getSetting, setSetting } from "@riavelon/core/settings";

export async function schedulerTick(): Promise<void> {
  const now = new Date();
  await Promise.all([enqueueDuePosts(now), fireDueResponsibilities(now), enqueueDueReports(now)]);
}

async function enqueueDuePosts(now: Date) {
  for (const post of await duePosts(now)) {
    await enqueue(JOBS.postPublish, { workspaceId: post.workspaceId, postId: post.id }, { singletonKey: `publish:${post.id}` });
  }
}

async function fireDueResponsibilities(now: Date) {
  for (const responsibility of await dueResponsibilities(now)) {
    try {
      if (await claimScheduledRun(responsibility)) await fireResponsibility(responsibility);
    } catch (err) {
      logger.error({ err, responsibilityId: responsibility.id }, "responsibility failed to fire");
    }
  }
}

const pad = (n: number) => String(n).padStart(2, "0");

async function enqueueDueReports(now: Date) {
  const workspaces = await db.select({ id: schema.handbook.workspaceId }).from(schema.handbook).where(isNotNull(schema.handbook.onboardedAt));
  for (const { id } of workspaces) {
    const employee = await getEmployee(id);
    const local = zonedParts(now, employee.timezone);
    const today = `${local.year}-${pad(local.month)}-${pad(local.day)}`;
    const [endH, endM] = employee.workEnd.split(":").map(Number);
    if (local.hour * 60 + local.minute < (endH || 0) * 60 + (endM || 0)) continue;
    if (local.weekday === 0 || local.weekday === 6) continue;

    // One report per day: the weekly one on Fridays (it covers today too), the daily one otherwise.
    const state = await getSetting(id, "reports");
    const weekly = local.weekday === 5 && state.weekly !== false;
    const period = weekly ? "weekly" : state.daily !== false ? "daily" : null;
    if (!period || state.lastDaily === today || state.lastWeekly === today) continue;

    await setSetting(id, "reports", period === "weekly" ? { lastWeekly: today } : { lastDaily: today });
    await enqueue(JOBS.reportGenerate, { workspaceId: id, period }, { singletonKey: `report:${period}:${id}:${today}` });
  }
}
