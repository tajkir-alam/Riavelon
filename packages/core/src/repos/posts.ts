import { and, asc, count, desc, eq, gte, ilike, inArray, isNull, lte, or, sql, type SQL } from "drizzle-orm";
import { db, schema, type DbOrTx } from "../db";
import type { Post, PostStatus } from "../db/schema";
import type { PlatformId, PostVariants, PublishResult } from "../domain";
import { newId } from "../id";

export type PostInput = {
  title: string;
  caption: string;
  variants?: PostVariants;
  hashtags?: string[];
  platforms: PlatformId[];
  mediaAssetIds?: string[];
  designId?: string | null;
  videoId?: string | null;
  scheduledAt?: Date | null;
  status?: PostStatus;
  rationale?: string | null;
  createdBy: "owner" | "riavelon";
  assignmentId?: string | null;
};

export type PostPatch = Partial<Omit<PostInput, "createdBy">> & { status?: PostStatus; reviewNote?: string | null; results?: PublishResult[]; publishedAt?: Date | null };

export const EDITABLE_STATUSES: PostStatus[] = ["draft", "in_review", "changes_requested", "approved", "failed"];

const normalizeTags = (tags: string[] = []) =>
  [...new Set(tags.map((t) => t.trim().replace(/^#+/, "").replace(/\s+/g, "")).filter(Boolean))];

const scoped = (workspaceId: string, id: string) => and(eq(schema.posts.workspaceId, workspaceId), eq(schema.posts.id, id));

export async function createPost(workspaceId: string, input: PostInput, tx: DbOrTx = db): Promise<Post> {
  const [row] = await tx
    .insert(schema.posts)
    .values({
      id: newId("post"),
      workspaceId,
      title: input.title,
      caption: input.caption,
      variants: input.variants ?? {},
      hashtags: normalizeTags(input.hashtags),
      platforms: input.platforms,
      mediaAssetIds: input.mediaAssetIds ?? [],
      designId: input.designId ?? null,
      videoId: input.videoId ?? null,
      scheduledAt: input.scheduledAt ?? null,
      status: input.status ?? "draft",
      rationale: input.rationale ?? null,
      createdBy: input.createdBy,
      assignmentId: input.assignmentId ?? null,
    })
    .returning();
  return row;
}

export async function updatePost(workspaceId: string, id: string, patch: PostPatch, tx: DbOrTx = db) {
  const values = { ...patch, ...(patch.hashtags ? { hashtags: normalizeTags(patch.hashtags) } : {}) };
  const [row] = await tx.update(schema.posts).set(values).where(scoped(workspaceId, id)).returning();
  return row;
}

export function getPost(workspaceId: string, id: string) {
  return db.query.posts.findFirst({ where: scoped(workspaceId, id) });
}

export function getPosts(workspaceId: string, ids: string[]) {
  if (!ids.length) return Promise.resolve([] as Post[]);
  return db.query.posts.findMany({ where: and(eq(schema.posts.workspaceId, workspaceId), inArray(schema.posts.id, ids)) });
}

export type PostFilter = {
  statuses?: PostStatus[];
  from?: Date;
  to?: Date;
  limit?: number;
  assignmentId?: string;
  platform?: PlatformId;
  query?: string;
  /** Calendar mode: match on the publish time if published, otherwise the scheduled time. */
  onCalendar?: boolean;
};

export function listPosts(workspaceId: string, filter: PostFilter = {}) {
  const where: SQL[] = [eq(schema.posts.workspaceId, workspaceId)];
  const when = filter.onCalendar ? sql`coalesce(${schema.posts.publishedAt}, ${schema.posts.scheduledAt})` : sql`${schema.posts.scheduledAt}`;
  if (filter.statuses?.length) where.push(inArray(schema.posts.status, filter.statuses));
  if (filter.from) where.push(sql`${when} >= ${filter.from.toISOString()}::timestamptz`);
  if (filter.to) where.push(sql`${when} <= ${filter.to.toISOString()}::timestamptz`);
  if (filter.assignmentId) where.push(eq(schema.posts.assignmentId, filter.assignmentId));
  if (filter.platform) where.push(sql`${schema.posts.platforms} @> ${JSON.stringify([filter.platform])}::jsonb`);
  if (filter.query) {
    const q = `%${filter.query.replace(/[%_\\]/g, "\\$&")}%`;
    where.push(or(ilike(schema.posts.title, q), ilike(schema.posts.caption, q), sql`${schema.posts.hashtags}::text ilike ${q}`)!);
  }
  return db.query.posts.findMany({
    where: and(...where),
    orderBy: filter.from || filter.onCalendar ? asc(when) : desc(schema.posts.updatedAt),
    limit: filter.limit ?? 200,
  });
}

export async function countPostsByStatus(workspaceId: string): Promise<Record<PostStatus, number>> {
  const rows = await db.select({ status: schema.posts.status, n: count() }).from(schema.posts).where(eq(schema.posts.workspaceId, workspaceId)).groupBy(schema.posts.status);
  const counts = { draft: 0, in_review: 0, changes_requested: 0, approved: 0, publishing: 0, published: 0, failed: 0 } satisfies Record<PostStatus, number>;
  for (const row of rows) counts[row.status] = row.n;
  return counts;
}

export async function duplicatePost(workspaceId: string, id: string) {
  const post = await getPost(workspaceId, id);
  if (!post) return null;
  return createPost(workspaceId, {
    title: `${post.title} (copy)`,
    caption: post.caption,
    variants: post.variants,
    hashtags: post.hashtags,
    platforms: post.platforms,
    mediaAssetIds: post.mediaAssetIds,
    designId: post.designId,
    videoId: post.videoId,
    createdBy: "owner",
  });
}

export async function deletePost(workspaceId: string, id: string) {
  await db.delete(schema.posts).where(scoped(workspaceId, id));
}

/** Moves a post into "publishing" unless someone else already did or it was pulled back for edits. */
/** A post stays `publishing` this long before another job may take it over (a crashed worker); longer than the publish job's expiry. */
const PUBLISH_LEASE_MS = 15 * 60_000;

/** Only one job publishes a post at a time, so a duplicate job can never post to a channel twice. */
export async function claimPostForPublishing(workspaceId: string, id: string) {
  const stale = new Date(Date.now() - PUBLISH_LEASE_MS);
  const [row] = await db
    .update(schema.posts)
    .set({ status: "publishing", updatedAt: new Date() })
    .where(and(scoped(workspaceId, id), or(inArray(schema.posts.status, ["approved", "failed"]), and(eq(schema.posts.status, "publishing"), lte(schema.posts.updatedAt, stale)))))
    .returning();
  return row ?? null;
}

/** Across all workspaces: approved posts whose time has come. Used by the scheduler. */
export function duePosts(now = new Date(), limit = 100) {
  return db.query.posts.findMany({
    where: and(eq(schema.posts.status, "approved"), lte(schema.posts.scheduledAt, now)),
    orderBy: asc(schema.posts.scheduledAt),
    limit,
  });
}

/** Approved posts with no time yet: the owner still needs to pick a slot. */
export function unscheduledApproved(workspaceId: string) {
  return db.query.posts.findMany({ where: and(eq(schema.posts.workspaceId, workspaceId), eq(schema.posts.status, "approved"), isNull(schema.posts.scheduledAt)), orderBy: desc(schema.posts.updatedAt) });
}
