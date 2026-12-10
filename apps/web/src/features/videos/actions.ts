"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logActivity } from "@riavelon/core/activity";
import { getAssets } from "@riavelon/core/repos/assets";
import { createVideo, deleteVideo, getVideo, queueVideoRender, updateVideo } from "@riavelon/core/repos/videos";
import {
  buildStoryboard,
  newBlankProject,
  projectAssetIds,
  projectDuration,
  StoryboardInputSchema,
  VIDEO_ASPECTS,
  VideoProjectSchema,
  type VideoProject,
} from "@riavelon/core/video";
import { action, UserFacingError } from "@/server/action";
import { toRenderState } from "./dto";
import { getBrandKit } from "./queries";

const Id = z.string().min(1).max(64);
const Name = z.string().trim().min(1, "Give the video a name").max(120);

async function assertAssetsOwned(workspaceId: string, project: VideoProject) {
  const ids = projectAssetIds(project);
  if (!ids.length) return;
  const found = await getAssets(workspaceId, ids);
  if (found.length !== ids.length) throw new UserFacingError("Some media in this video is no longer in your library.");
}

async function requireVideo(workspaceId: string, id: string) {
  const video = await getVideo(workspaceId, id);
  if (!video) throw new UserFacingError("That video no longer exists.");
  return video;
}

export const createVideoFromStoryboard = action(z.object({ name: Name, input: StoryboardInputSchema }), async ({ name, input }, { workspace, user }) => {
  const project = buildStoryboard(input, await getBrandKit(workspace.id));
  await assertAssetsOwned(workspace.id, project);
  const video = await createVideo(workspace.id, { name, project, createdBy: "owner" });
  await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "created", subjectType: "video", subjectId: video.id, summary: `Created video “${name}”` });
  revalidatePath("/videos");
  return { id: video.id };
});

export const createBlankVideo = action(
  z.object({ name: Name, aspect: z.enum(VIDEO_ASPECTS.map((a) => a.id) as [string, ...string[]]) }),
  async ({ name, aspect }, { workspace, user }) => {
    const { colors } = await getBrandKit(workspace.id);
    const video = await createVideo(workspace.id, { name, project: newBlankProject(aspect, colors.dark), createdBy: "owner" });
    await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "created", subjectType: "video", subjectId: video.id, summary: `Created video “${name}”` });
    revalidatePath("/videos");
    return { id: video.id };
  },
);

export const saveVideoProject = action(z.object({ id: Id, project: VideoProjectSchema }), async ({ id, project }, { workspace }) => {
  await requireVideo(workspace.id, id);
  await assertAssetsOwned(workspace.id, project);
  const row = await updateVideo(workspace.id, id, { project });
  return { updatedAt: row.updatedAt.toISOString(), duration: projectDuration(project) };
});

export const renameVideo = action(z.object({ id: Id, name: Name }), async ({ id, name }, { workspace }) => {
  await requireVideo(workspace.id, id);
  await updateVideo(workspace.id, id, { name });
  revalidatePath("/videos");
  return { name };
});

export const duplicateVideo = action(z.object({ id: Id }), async ({ id }, { workspace }) => {
  const source = await requireVideo(workspace.id, id);
  const copy = await createVideo(workspace.id, { name: `${source.name} (copy)`.slice(0, 120), project: source.project, createdBy: "owner" });
  revalidatePath("/videos");
  return { id: copy.id };
});

export const removeVideo = action(z.object({ id: Id }), async ({ id }, { workspace, user }) => {
  const video = await requireVideo(workspace.id, id);
  await deleteVideo(workspace.id, id);
  await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "deleted", subjectType: "video", subjectId: id, summary: `Deleted video “${video.name}”` });
  revalidatePath("/videos");
  return null;
});

export const requestVideoRender = action(z.object({ id: Id }), async ({ id }, { workspace, user }) => {
  const video = await requireVideo(workspace.id, id);
  if (video.renderStatus === "queued" || video.renderStatus === "rendering") return toRenderState(video);
  if (projectDuration(video.project) < 0.5) throw new UserFacingError("Add at least one clip before rendering.");
  const row = await queueVideoRender(workspace.id, id);
  await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "rendered", subjectType: "video", subjectId: id, summary: `Started rendering “${video.name}”` });
  return toRenderState(row);
});

export const fetchVideoRenderState = action(z.object({ id: Id }), async ({ id }, { workspace }) => toRenderState(await requireVideo(workspace.id, id)));
