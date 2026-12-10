import "server-only";
import { and, count, eq, inArray, isNull } from "@riavelon/core/db/orm";
import { db, schema } from "@riavelon/core/db";
import { env } from "@riavelon/core/env";
import { getTools } from "@riavelon/core/settings";

export async function getShellCounts(workspaceId: string) {
  const ws = (t: { workspaceId: typeof schema.posts.workspaceId | typeof schema.assignments.workspaceId | typeof schema.inboxItems.workspaceId }) => eq(t.workspaceId, workspaceId);
  const [[postsInReview], [handIns], [active], [waiting], [inbox], [working]] = await Promise.all([
    db.select({ n: count() }).from(schema.posts).where(and(ws(schema.posts), eq(schema.posts.status, "in_review"), isNull(schema.posts.assignmentId))),
    db.select({ n: count() }).from(schema.assignments).where(and(ws(schema.assignments), eq(schema.assignments.status, "review"))),
    db.select({ n: count() }).from(schema.assignments).where(and(ws(schema.assignments), inArray(schema.assignments.status, ["todo", "in_progress", "waiting"]))),
    db.select({ n: count() }).from(schema.assignments).where(and(ws(schema.assignments), eq(schema.assignments.status, "waiting"))),
    db.select({ n: count() }).from(schema.inboxItems).where(and(ws(schema.inboxItems), isNull(schema.inboxItems.readAt))),
    db.select({ n: count() }).from(schema.assignments).where(and(ws(schema.assignments), eq(schema.assignments.working, true))),
  ]);
  return {
    counts: { review: postsInReview.n + handIns.n, inbox: inbox.n, active: active.n, waiting: waiting.n },
    working: working.n,
  };
}

export async function getToolsStatus(workspaceId: string): Promise<"ready" | "missing"> {
  const tools = await getTools(workspaceId);
  if (tools.anthropicKey) return "ready";
  const e = env();
  return e.RIAVELON_PLATFORM_AI && e.ANTHROPIC_API_KEY ? "ready" : "missing";
}

export async function listUserWorkspaces(userId: string) {
  return db
    .select({ id: schema.organization.id, name: schema.organization.name })
    .from(schema.member)
    .innerJoin(schema.organization, eq(schema.member.organizationId, schema.organization.id))
    .where(eq(schema.member.userId, userId))
    .orderBy(schema.organization.name);
}
