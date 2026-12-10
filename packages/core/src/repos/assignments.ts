import { and, asc, desc, eq, inArray, isNull, max, type SQL } from "drizzle-orm";
import { logActivity } from "../activity";
import { db, schema, type DbOrTx } from "../db";
import type { Assignment, AssignmentEvent, AssignmentStatus, AssignmentType } from "../db/schema";
import type { AssignmentBrief, Deliverable } from "../domain";
import { newId } from "../id";
import { enqueue, JOBS } from "../queue";
import { getEmployee } from "../settings";
import { notify, resolveInbox, resolveQuestions } from "./inbox";

export type NewAssignment = {
  title: string;
  type: AssignmentType;
  brief: AssignmentBrief;
  priority?: Assignment["priority"];
  dueAt?: Date | null;
  source?: Assignment["source"];
  responsibilityId?: string | null;
  createdByUserId?: string | null;
};

export async function createAssignment(workspaceId: string, input: NewAssignment, options: { start?: boolean } = {}): Promise<Assignment> {
  let created: Assignment | undefined;
  for (let attempt = 0; attempt < 4 && !created; attempt++) {
    try {
      created = await db.transaction(async (tx) => {
        const [{ value }] = await tx.select({ value: max(schema.assignments.number) }).from(schema.assignments).where(eq(schema.assignments.workspaceId, workspaceId));
        const [row] = await tx
          .insert(schema.assignments)
          .values({
            id: newId("asg"),
            workspaceId,
            number: (value ?? 0) + 1,
            title: input.title.trim(),
            type: input.type,
            brief: input.brief,
            priority: input.priority ?? "normal",
            dueAt: input.dueAt ?? null,
            source: input.source ?? "owner",
            responsibilityId: input.responsibilityId ?? null,
            createdByUserId: input.createdByUserId ?? null,
          })
          .returning();
        await addEvent(workspaceId, row.id, { kind: "created", actor: input.source === "responsibility" ? "system" : "user", userId: input.createdByUserId, body: "" }, tx);
        await logActivity(
          { workspaceId, actor: input.source === "responsibility" ? "system" : "user", userId: input.createdByUserId ?? null, verb: "assigned", subjectType: "assignment", subjectId: row.id, summary: `Assigned “${row.title}”` },
          tx,
        );
        return row;
      });
    } catch (error) {
      const code = (error as { code?: string; cause?: { code?: string } }).code ?? (error as { cause?: { code?: string } }).cause?.code;
      if (code !== "23505") throw error;
    }
  }
  if (!created) throw new Error("Could not allocate an assignment number");
  if (options.start !== false) await enqueue(JOBS.assignmentRun, { workspaceId, assignmentId: created.id, reason: "start" }, { singletonKey: created.id });
  return created;
}

export function getAssignment(workspaceId: string, id: string) {
  return db.query.assignments.findFirst({ where: and(eq(schema.assignments.workspaceId, workspaceId), eq(schema.assignments.id, id)) });
}

export function listAssignments(workspaceId: string, filter: { statuses?: AssignmentStatus[]; limit?: number } = {}) {
  const where: SQL[] = [eq(schema.assignments.workspaceId, workspaceId)];
  if (filter.statuses?.length) where.push(inArray(schema.assignments.status, filter.statuses));
  return db.query.assignments.findMany({ where: and(...where), orderBy: desc(schema.assignments.updatedAt), limit: filter.limit ?? 300 });
}

export function listEvents(workspaceId: string, assignmentId: string) {
  return db.query.assignmentEvents.findMany({
    where: and(eq(schema.assignmentEvents.workspaceId, workspaceId), eq(schema.assignmentEvents.assignmentId, assignmentId)),
    orderBy: asc(schema.assignmentEvents.createdAt),
  });
}

export type EventInput = Pick<AssignmentEvent, "kind" | "actor"> & { body?: string; userId?: string | null; data?: Record<string, unknown> | null };

export async function addEvent(workspaceId: string, assignmentId: string, input: EventInput, tx: DbOrTx = db) {
  const [row] = await tx
    .insert(schema.assignmentEvents)
    .values({ id: newId("evt"), workspaceId, assignmentId, kind: input.kind, actor: input.actor, userId: input.userId ?? null, body: input.body ?? "", data: input.data ?? null })
    .returning();
  await tx.update(schema.assignments).set({ updatedAt: new Date() }).where(eq(schema.assignments.id, assignmentId));
  return row;
}

async function patch(workspaceId: string, id: string, values: Partial<Assignment>, tx: DbOrTx = db) {
  const [row] = await tx.update(schema.assignments).set(values).where(and(eq(schema.assignments.workspaceId, workspaceId), eq(schema.assignments.id, id))).returning();
  return row;
}

export async function startWorking(workspaceId: string, id: string) {
  const current = await getAssignment(workspaceId, id);
  return patch(workspaceId, id, { status: "in_progress", working: true, currentStep: "Reading the brief", startedAt: current?.startedAt ?? new Date() });
}

export async function stopWorking(workspaceId: string, id: string) {
  return patch(workspaceId, id, { working: false, currentStep: null });
}

export async function logStep(workspaceId: string, id: string, step: string) {
  await patch(workspaceId, id, { currentStep: step.slice(0, 160) });
  await addEvent(workspaceId, id, { kind: "log", actor: "riavelon", body: step });
}

export async function addDeliverables(workspaceId: string, id: string, items: Deliverable[]) {
  const current = await getAssignment(workspaceId, id);
  if (!current) return;
  const merged = [...current.deliverables];
  for (const item of items) if (!merged.some((d) => d.kind === item.kind && d.id === item.id)) merged.push(item);
  await patch(workspaceId, id, { deliverables: merged });
}

export async function askOwner(workspaceId: string, id: string, question: string, options: string[] = []) {
  const assignment = await patch(workspaceId, id, { status: "waiting", working: false, currentStep: null });
  await addEvent(workspaceId, id, { kind: "question", actor: "riavelon", body: question, data: options.length ? { options } : null });
  const employee = await getEmployee(workspaceId);
  await notify(workspaceId, {
    kind: "question",
    title: `${employee.name} has a question about #${assignment.number} ${assignment.title}`,
    body: question,
    href: `/assignments/${id}`,
    assignmentId: id,
  });
}

export async function answerQuestion(workspaceId: string, id: string, userId: string, answer: string) {
  await db.transaction(async (tx) => {
    await addEvent(workspaceId, id, { kind: "answer", actor: "user", userId, body: answer }, tx);
    await resolveQuestions(workspaceId, id, tx);
    await patch(workspaceId, id, { status: "in_progress" }, tx);
  });
  await enqueue(JOBS.assignmentRun, { workspaceId, assignmentId: id, reason: "answer" }, { singletonKey: id });
}

export async function addComment(workspaceId: string, id: string, userId: string, body: string) {
  return addEvent(workspaceId, id, { kind: "comment", actor: "user", userId, body });
}

export async function handIn(workspaceId: string, id: string, note: string, deliverables: Deliverable[]) {
  await addDeliverables(workspaceId, id, deliverables);
  const assignment = await patch(workspaceId, id, { status: "review", handInNote: note, handedInAt: new Date(), working: false, currentStep: null });
  const postIds = assignment.deliverables.filter((d) => d.kind === "post").map((d) => d.id);
  if (postIds.length) {
    await db
      .update(schema.posts)
      .set({ status: "in_review" })
      .where(and(eq(schema.posts.workspaceId, workspaceId), inArray(schema.posts.id, postIds), inArray(schema.posts.status, ["draft", "changes_requested"])));
  }
  await addEvent(workspaceId, id, { kind: "hand_in", actor: "riavelon", body: note, data: { deliverables: assignment.deliverables } });
  const employee = await getEmployee(workspaceId);
  await logActivity({ workspaceId, actor: "riavelon", verb: "handed_in", subjectType: "assignment", subjectId: id, summary: `${employee.name} handed in “${assignment.title}”` });

  if (employee.trust === "autonomous") {
    await approveAssignment(workspaceId, id, null, "Auto-approved (autonomous trust level)");
    return;
  }
  await notify(workspaceId, {
    kind: "hand_in",
    title: `Ready for review: #${assignment.number} ${assignment.title}`,
    body: note,
    href: `/assignments/${id}`,
    assignmentId: id,
  });
}

export async function approveAssignment(workspaceId: string, id: string, userId: string | null, note = "") {
  const assignment = await db.transaction(async (tx) => {
    const row = await patch(workspaceId, id, { status: "done", completedAt: new Date(), working: false, currentStep: null }, tx);
    const postIds = row.deliverables.filter((d) => d.kind === "post").map((d) => d.id);
    if (postIds.length) {
      await tx
        .update(schema.posts)
        .set({ status: "approved" })
        .where(and(eq(schema.posts.workspaceId, workspaceId), inArray(schema.posts.id, postIds), inArray(schema.posts.status, ["draft", "in_review", "changes_requested"])));
      if (row.brief.fields.window === "asap") {
        await tx
          .update(schema.posts)
          .set({ scheduledAt: new Date() })
          .where(and(eq(schema.posts.workspaceId, workspaceId), inArray(schema.posts.id, postIds), eq(schema.posts.status, "approved"), isNull(schema.posts.scheduledAt)));
      }
    }
    await addEvent(workspaceId, id, { kind: "approved", actor: userId ? "user" : "system", userId, body: note }, tx);
    await resolveInbox(workspaceId, id, ["hand_in"], tx);
    await logActivity({ workspaceId, actor: userId ? "user" : "system", userId, verb: "approved", subjectType: "assignment", subjectId: id, summary: `Approved “${row.title}”` }, tx);
    return row;
  });
  return assignment;
}

export async function requestChanges(workspaceId: string, id: string, userId: string, note: string) {
  const current = await getAssignment(workspaceId, id);
  if (!current) throw new Error("Assignment not found");
  await db.transaction(async (tx) => {
    await patch(workspaceId, id, { status: "in_progress", revisions: current.revisions + 1, handInNote: null }, tx);
    const postIds = current.deliverables.filter((d) => d.kind === "post").map((d) => d.id);
    if (postIds.length) {
      await tx
        .update(schema.posts)
        .set({ status: "changes_requested", reviewNote: note })
        .where(and(eq(schema.posts.workspaceId, workspaceId), inArray(schema.posts.id, postIds), inArray(schema.posts.status, ["draft", "in_review", "approved"])));
    }
    await addEvent(workspaceId, id, { kind: "changes_requested", actor: "user", userId, body: note }, tx);
    await resolveInbox(workspaceId, id, ["hand_in"], tx);
    await logActivity({ workspaceId, actor: "user", userId, verb: "requested_changes", subjectType: "assignment", subjectId: id, summary: `Requested changes on “${current.title}”` }, tx);
  });
  await enqueue(JOBS.assignmentRun, { workspaceId, assignmentId: id, reason: "revision" }, { singletonKey: id });
}

export async function setAssignmentStatus(workspaceId: string, id: string, status: AssignmentStatus, userId: string) {
  const row = await patch(workspaceId, id, { status, ...(status === "done" ? { completedAt: new Date() } : {}), ...(status === "cancelled" ? { working: false, currentStep: null } : {}) });
  await addEvent(workspaceId, id, { kind: "status", actor: "user", userId, body: status });
  return row;
}

export async function retryAssignment(workspaceId: string, id: string) {
  await patch(workspaceId, id, { status: "todo" });
  await resolveInbox(workspaceId, id, ["failure"]);
  await enqueue(JOBS.assignmentRun, { workspaceId, assignmentId: id, reason: "retry" }, { singletonKey: id });
}

export async function failAssignment(workspaceId: string, id: string, message: string) {
  const row = await patch(workspaceId, id, { status: "waiting", working: false, currentStep: null });
  await addEvent(workspaceId, id, { kind: "error", actor: "system", body: message });
  await notify(workspaceId, { kind: "failure", title: `#${row.number} ${row.title} is blocked`, body: message, href: `/assignments/${id}`, assignmentId: id });
}
