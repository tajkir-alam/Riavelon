import { and, desc, eq, inArray } from "drizzle-orm";
import { db, schema, type DbOrTx } from "../db";
import type { Video } from "../db/schema";
import type { VideoProject } from "../video/types";
import { newId } from "../id";
import { enqueue, JOBS } from "../queue";

export function listVideos(workspaceId: string, limit = 200) {
  return db.query.videos.findMany({ where: eq(schema.videos.workspaceId, workspaceId), orderBy: desc(schema.videos.updatedAt), limit });
}

export function getVideo(workspaceId: string, id: string) {
  return db.query.videos.findFirst({ where: and(eq(schema.videos.workspaceId, workspaceId), eq(schema.videos.id, id)) });
}

export function getVideos(workspaceId: string, ids: string[]) {
  if (!ids.length) return Promise.resolve([] as Video[]);
  return db.query.videos.findMany({ where: and(eq(schema.videos.workspaceId, workspaceId), inArray(schema.videos.id, ids)) });
}

export async function createVideo(
  workspaceId: string,
  input: { name: string; project: VideoProject; createdBy: "owner" | "riavelon"; assignmentId?: string | null },
  tx: DbOrTx = db,
) {
  const [row] = await tx
    .insert(schema.videos)
    .values({ id: newId("vid"), workspaceId, ...input, assignmentId: input.assignmentId ?? null })
    .returning();
  return row;
}

export async function updateVideo(
  workspaceId: string,
  id: string,
  patch: Partial<Pick<Video, "name" | "project" | "posterAssetId" | "renderAssetId" | "renderStatus" | "renderProgress" | "renderError" | "renderedAt">>,
) {
  const [row] = await db.update(schema.videos).set(patch).where(and(eq(schema.videos.workspaceId, workspaceId), eq(schema.videos.id, id))).returning();
  return row;
}

export async function deleteVideo(workspaceId: string, id: string) {
  await db.delete(schema.videos).where(and(eq(schema.videos.workspaceId, workspaceId), eq(schema.videos.id, id)));
}

/** Marks the video queued and hands it to the renderer; a render already queued for it is not duplicated. */
export async function queueVideoRender(workspaceId: string, id: string) {
  const row = await updateVideo(workspaceId, id, { renderStatus: "queued", renderProgress: 0, renderError: null });
  try {
    await enqueue(JOBS.videoRender, { workspaceId, videoId: id }, { singletonKey: `video-render:${id}` });
  } catch (error) {
    await updateVideo(workspaceId, id, { renderStatus: "failed", renderError: "Could not queue the render." });
    throw error;
  }
  return row;
}
