import "server-only";
import { and, desc, eq, gte, inArray, isNull, ne, or, sum } from "@riavelon/core/db/orm";
import { db, schema } from "@riavelon/core/db";
import type { Assignment, AssignmentEvent, Design, Post, Video } from "@riavelon/core/db/schema";
import { getAssets } from "@riavelon/core/repos/assets";
import { listEvents } from "@riavelon/core/repos/assignments";
import { getDesigns } from "@riavelon/core/repos/designs";
import { getPosts } from "@riavelon/core/repos/posts";
import { getVideos } from "@riavelon/core/repos/videos";
import { toAssetDTO, type AssetDTO } from "@/features/assets/dto";
import type { PostDTO } from "@/features/posts/dto";
import { toPostDTOs } from "@/features/posts/queries";

export type BoardCard = Pick<
  Assignment,
  "id" | "number" | "title" | "type" | "status" | "priority" | "dueAt" | "working" | "currentStep" | "revisions" | "source" | "createdAt" | "updatedAt" | "handedInAt"
> & { deliverableCount: number };

export async function listBoard(workspaceId: string): Promise<BoardCard[]> {
  const since = new Date(Date.now() - 30 * 86_400_000);
  const a = schema.assignments;
  const rows = await db.query.assignments.findMany({
    where: and(eq(a.workspaceId, workspaceId), or(inArray(a.status, ["todo", "in_progress", "waiting", "review"]), and(ne(a.status, "todo"), gte(a.updatedAt, since)))),
    orderBy: desc(a.updatedAt),
    limit: 400,
  });
  return rows.map(({ deliverables, ...r }) => ({
    id: r.id,
    number: r.number,
    title: r.title,
    type: r.type,
    status: r.status,
    priority: r.priority,
    dueAt: r.dueAt,
    working: r.working,
    currentStep: r.currentStep,
    revisions: r.revisions,
    source: r.source,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    handedInAt: r.handedInAt,
    deliverableCount: deliverables.length,
  }));
}

export type DocumentDeliverable = { id: string; title: string; markdown: string; createdAt: Date };

export type AssignmentDetail = {
  assignment: Assignment;
  events: (AssignmentEvent & { userName: string | null })[];
  posts: Post[];
  postCards: PostDTO[];
  designs: Design[];
  videos: Video[];
  documents: DocumentDeliverable[];
  assets: Record<string, AssetDTO>;
  costUsd: number;
  runs: number;
};

export async function loadAssignmentDetail(workspaceId: string, id: string): Promise<AssignmentDetail | null> {
  const assignment = await db.query.assignments.findFirst({ where: and(eq(schema.assignments.workspaceId, workspaceId), eq(schema.assignments.id, id)) });
  if (!assignment) return null;
  const ids = (kind: string) => assignment.deliverables.filter((d) => d.kind === kind).map((d) => d.id);

  const [events, posts, designs, videos, [cost], runs] = await Promise.all([
    listEvents(workspaceId, id),
    getPosts(workspaceId, ids("post")),
    getDesigns(workspaceId, ids("design")),
    getVideos(workspaceId, ids("video")),
    db.select({ total: sum(schema.agentRuns.costUsd) }).from(schema.agentRuns).where(eq(schema.agentRuns.assignmentId, id)),
    db.$count(schema.agentRuns, and(eq(schema.agentRuns.assignmentId, id), isNull(schema.agentRuns.error))),
  ]);

  const userIds = [...new Set(events.map((e) => e.userId).filter((u): u is string => Boolean(u)))];
  const users = userIds.length ? await db.select({ id: schema.user.id, name: schema.user.name }).from(schema.user).where(inArray(schema.user.id, userIds)) : [];
  const names = new Map(users.map((u) => [u.id, u.name]));

  const reportIds = new Set(ids("report"));
  const documents = events
    .filter((e) => reportIds.has(e.id) && e.data && typeof e.data === "object" && "document" in e.data)
    .map((e) => {
      const doc = (e.data as { document: { title: string; markdown: string } }).document;
      return { id: e.id, title: doc.title, markdown: doc.markdown, createdAt: e.createdAt };
    });

  const assetIds = [
    ...posts.flatMap((p) => p.mediaAssetIds),
    ...designs.flatMap((d) => (d.renderAssetId ? [d.renderAssetId] : [])),
    ...videos.flatMap((v) => [v.renderAssetId, v.posterAssetId].filter((x): x is string => Boolean(x))),
    ...assignment.brief.referenceAssetIds,
  ];
  const assets = Object.fromEntries((await getAssets(workspaceId, [...new Set(assetIds)])).map((a) => [a.id, toAssetDTO(a)]));

  const order = (kind: string) => (x: { id: string }) => ids(kind).indexOf(x.id);
  const sortedPosts = posts.sort((x, y) => order("post")(x) - order("post")(y));
  return {
    assignment,
    events: events.map((e) => ({ ...e, userName: e.userId ? (names.get(e.userId) ?? "Teammate") : null })),
    posts: sortedPosts,
    postCards: await toPostDTOs(workspaceId, sortedPosts),
    designs,
    videos,
    documents,
    assets,
    costUsd: Number(cost?.total ?? 0),
    runs,
  };
}
