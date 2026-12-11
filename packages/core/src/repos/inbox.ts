import { and, count, desc, eq, gte, inArray, isNull } from "drizzle-orm";
import { db, schema, type DbOrTx } from "../db";
import type { InboxItem } from "../db/schema";
import { newId } from "../id";

export type InboxInput = Pick<InboxItem, "kind" | "title"> & Partial<Pick<InboxItem, "body" | "href" | "assignmentId">>;

export async function notify(workspaceId: string, input: InboxInput, tx: DbOrTx = db) {
  const [row] = await tx.insert(schema.inboxItems).values({ id: newId("inb"), workspaceId, body: "", ...input }).returning();
  return row;
}

/** True when a report already reached the inbox since `since`. */
export async function hasReportSince(workspaceId: string, since: Date) {
  const row = await db.query.inboxItems.findFirst({
    where: and(eq(schema.inboxItems.workspaceId, workspaceId), eq(schema.inboxItems.kind, "report"), gte(schema.inboxItems.createdAt, since)),
    columns: { id: true },
  });
  return Boolean(row);
}

export function listInbox(workspaceId: string, limit = 100) {
  return db.query.inboxItems.findMany({ where: eq(schema.inboxItems.workspaceId, workspaceId), orderBy: desc(schema.inboxItems.createdAt), limit });
}

export async function unreadInboxCount(workspaceId: string) {
  const [row] = await db.select({ n: count() }).from(schema.inboxItems).where(and(eq(schema.inboxItems.workspaceId, workspaceId), isNull(schema.inboxItems.readAt)));
  return row.n;
}

export async function markInboxRead(workspaceId: string, id?: string) {
  const where = id
    ? and(eq(schema.inboxItems.workspaceId, workspaceId), eq(schema.inboxItems.id, id))
    : and(eq(schema.inboxItems.workspaceId, workspaceId), isNull(schema.inboxItems.readAt));
  await db.update(schema.inboxItems).set({ readAt: new Date() }).where(where);
}

export async function resolveInbox(workspaceId: string, assignmentId: string, kinds: InboxItem["kind"][], tx: DbOrTx = db) {
  await tx
    .update(schema.inboxItems)
    .set({ resolvedAt: new Date(), readAt: new Date() })
    .where(and(eq(schema.inboxItems.workspaceId, workspaceId), eq(schema.inboxItems.assignmentId, assignmentId), inArray(schema.inboxItems.kind, kinds), isNull(schema.inboxItems.resolvedAt)));
}

export const resolveQuestions = (workspaceId: string, assignmentId: string, tx: DbOrTx = db) => resolveInbox(workspaceId, assignmentId, ["question", "failure"], tx);
