import { and, asc, desc, eq, lte, sql } from "drizzle-orm";
import { db, schema } from "../db";
import type { AssignmentType, Responsibility } from "../db/schema";
import type { ResponsibilitySchedule } from "../domain";
import { newId } from "../id";
import { nextRunAt } from "../schedule";
import { getEmployee } from "../settings";
import { createAssignment } from "./assignments";

export type ResponsibilityInput = { name: string; type: AssignmentType; instruction: string; schedule: ResponsibilitySchedule; enabled?: boolean };

export function listResponsibilities(workspaceId: string) {
  return db.query.responsibilities.findMany({ where: eq(schema.responsibilities.workspaceId, workspaceId), orderBy: desc(schema.responsibilities.createdAt) });
}

export function getResponsibility(workspaceId: string, id: string) {
  return db.query.responsibilities.findFirst({ where: and(eq(schema.responsibilities.workspaceId, workspaceId), eq(schema.responsibilities.id, id)) });
}

async function computeNext(workspaceId: string, schedule: ResponsibilitySchedule, from = new Date()) {
  const employee = await getEmployee(workspaceId);
  return nextRunAt(schedule, employee.timezone, from);
}

export async function createResponsibility(workspaceId: string, input: ResponsibilityInput) {
  const enabled = input.enabled ?? true;
  const [row] = await db
    .insert(schema.responsibilities)
    .values({ id: newId("rsp"), workspaceId, ...input, enabled, nextRunAt: enabled ? await computeNext(workspaceId, input.schedule) : null })
    .returning();
  return row;
}

export async function updateResponsibility(workspaceId: string, id: string, patch: Partial<ResponsibilityInput>) {
  const current = await getResponsibility(workspaceId, id);
  if (!current) throw new Error("Responsibility not found");
  const schedule = patch.schedule ?? current.schedule;
  const enabled = patch.enabled ?? current.enabled;
  const [row] = await db
    .update(schema.responsibilities)
    .set({ ...patch, nextRunAt: enabled ? await computeNext(workspaceId, schedule) : null })
    .where(and(eq(schema.responsibilities.workspaceId, workspaceId), eq(schema.responsibilities.id, id)))
    .returning();
  return row;
}

export async function deleteResponsibility(workspaceId: string, id: string) {
  await db.delete(schema.responsibilities).where(and(eq(schema.responsibilities.workspaceId, workspaceId), eq(schema.responsibilities.id, id)));
}

/**
 * Moves a due responsibility to its next run before any work is created, so a failure afterwards or a
 * second scheduler tick can never fire the same slot twice. False when another tick already took it.
 */
export async function claimScheduledRun(responsibility: Responsibility) {
  if (!responsibility.nextRunAt) return false;
  const [claimed] = await db
    .update(schema.responsibilities)
    .set({ nextRunAt: await computeNext(responsibility.workspaceId, responsibility.schedule, new Date(Date.now() + 60_000)) })
    .where(and(eq(schema.responsibilities.id, responsibility.id), eq(schema.responsibilities.nextRunAt, responsibility.nextRunAt)))
    .returning({ id: schema.responsibilities.id });
  return Boolean(claimed);
}

/** Creates the assignment for one run. The scheduler claims the slot first with `claimScheduledRun`. */
export async function fireResponsibility(responsibility: Responsibility) {
  const { workspaceId } = responsibility;
  const today = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(new Date());
  const assignment = await createAssignment(workspaceId, {
    title: `${responsibility.name} · ${today}`,
    type: responsibility.type,
    brief: { instructions: responsibility.instruction, fields: {}, referenceAssetIds: [], platforms: [] },
    source: "responsibility",
    responsibilityId: responsibility.id,
  });
  await db
    .update(schema.responsibilities)
    .set({
      lastRunAt: new Date(),
      lastAssignmentId: assignment.id,
      runCount: sql`${schema.responsibilities.runCount} + 1`,
    })
    .where(eq(schema.responsibilities.id, responsibility.id));
  return assignment;
}

export function dueResponsibilities(now = new Date(), limit = 50) {
  return db.query.responsibilities.findMany({
    where: and(eq(schema.responsibilities.enabled, true), lte(schema.responsibilities.nextRunAt, now)),
    orderBy: asc(schema.responsibilities.nextRunAt),
    limit,
  });
}

export async function rescheduleAll(workspaceId: string) {
  const rows = await listResponsibilities(workspaceId);
  for (const row of rows) if (row.enabled) await updateResponsibility(workspaceId, row.id, {});
}

/** Assignments created by responsibilities, newest first, capped per responsibility. */
export async function listResponsibilityRuns(workspaceId: string, perResponsibility = 6) {
  const rows = await db
    .select({
      id: schema.assignments.id,
      number: schema.assignments.number,
      title: schema.assignments.title,
      status: schema.assignments.status,
      responsibilityId: schema.assignments.responsibilityId,
      createdAt: schema.assignments.createdAt,
    })
    .from(schema.assignments)
    .where(and(eq(schema.assignments.workspaceId, workspaceId), eq(schema.assignments.source, "responsibility")))
    .orderBy(desc(schema.assignments.createdAt))
    .limit(500);
  const grouped = new Map<string, typeof rows>();
  for (const row of rows) {
    if (!row.responsibilityId) continue;
    const list = grouped.get(row.responsibilityId) ?? [];
    if (list.length < perResponsibility) list.push(row);
    grouped.set(row.responsibilityId, list);
  }
  return grouped;
}
