"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logActivity } from "@riavelon/core/activity";
import type { PostStatus } from "@riavelon/core/db/schema";
import { PLATFORM_IDS, PLATFORMS, type PlatformId } from "@riavelon/core/domain";
import { validatePostText } from "@riavelon/core/publishing";
import { enqueue, JOBS } from "@riavelon/core/queue";
import { getAssets } from "@riavelon/core/repos/assets";
import { getDesign } from "@riavelon/core/repos/designs";
import { createPost, deletePost, duplicatePost, EDITABLE_STATUSES, getPost, updatePost } from "@riavelon/core/repos/posts";
import { approvePost } from "@riavelon/core/repos/review";
import { getVideo } from "@riavelon/core/repos/videos";
import { action, UserFacingError } from "@/server/action";
import type { PostDTO } from "./dto";
import { listLinkables, toPostDTO } from "./queries";

const Platform = z.enum(PLATFORM_IDS);
const IsoDate = z.iso.datetime({ offset: true });

const DraftSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().max(160),
  caption: z.string().max(65_000),
  variants: z.partialRecord(Platform, z.object({ caption: z.string().max(65_000) })),
  hashtags: z.array(z.string().trim().max(80)).max(60),
  platforms: z.array(Platform).max(PLATFORM_IDS.length),
  mediaAssetIds: z.array(z.string()).max(20),
  designId: z.string().nullable(),
  videoId: z.string().nullable(),
  scheduledAt: IsoDate.nullable(),
});

const Intent = z.enum(["save", "review", "approve", "publish", "unapprove"]);
const MEDIA_REQUIRED: PlatformId[] = ["instagram", "tiktok"];

function refresh(id?: string) {
  revalidatePath("/posts");
  revalidatePath("/calendar");
  revalidatePath("/", "layout");
  if (id) revalidatePath(`/posts/${id}`);
}

const autoTitle = (caption: string) => caption.trim().split("\n")[0].replace(/#[\p{L}\p{N}_]+/gu, "").trim().slice(0, 60) || "Untitled post";

async function readyMediaCount(workspaceId: string, draft: z.infer<typeof DraftSchema>) {
  const [assets, design, video] = await Promise.all([
    getAssets(workspaceId, draft.mediaAssetIds),
    draft.designId ? getDesign(workspaceId, draft.designId) : null,
    draft.videoId ? getVideo(workspaceId, draft.videoId) : null,
  ]);
  if (assets.length !== draft.mediaAssetIds.length) throw new UserFacingError("Some attached media no longer exists. Remove it and try again.");
  if (draft.designId && !design) throw new UserFacingError("The linked design no longer exists.");
  if (draft.videoId && !video) throw new UserFacingError("The linked video no longer exists.");
  const ids = new Set(draft.mediaAssetIds);
  if (design?.renderAssetId) ids.add(design.renderAssetId);
  if (video?.renderAssetId && video.renderStatus === "ready") ids.add(video.renderAssetId);
  return { count: ids.size, designUnrendered: !!design && !design.renderAssetId, videoUnrendered: !!video && video.renderStatus !== "ready" };
}

async function assertPublishable(workspaceId: string, draft: z.infer<typeof DraftSchema>) {
  if (draft.platforms.length === 0) throw new UserFacingError("Pick at least one platform.");
  const media = await readyMediaCount(workspaceId, draft);
  if (media.designUnrendered) throw new UserFacingError("The linked design hasn't been exported yet. Open it in the Design Studio and export it first.");
  if (media.videoUnrendered) throw new UserFacingError("The linked video hasn't finished rendering yet.");
  const problems = validatePostText(draft, media.count);
  if (problems.length) throw new UserFacingError(problems[0].message);
  const needsMedia = draft.platforms.find((p) => MEDIA_REQUIRED.includes(p));
  if (needsMedia && media.count === 0) throw new UserFacingError(`${PLATFORMS[needsMedia].label} posts need at least one image or video.`);
}

export const savePost = action(z.object({ draft: DraftSchema, intent: Intent }), async ({ draft, intent }, { workspace, user }): Promise<PostDTO> => {
  const existing = draft.id ? await getPost(workspace.id, draft.id) : null;
  if (draft.id && !existing) throw new UserFacingError("This post no longer exists.");
  if (existing && !EDITABLE_STATUSES.includes(existing.status)) throw new UserFacingError("This post is already being published and can't be edited.");

  const scheduledAt = draft.scheduledAt ? new Date(draft.scheduledAt) : null;
  const fields = {
    title: draft.title || autoTitle(draft.caption),
    caption: draft.caption,
    variants: Object.fromEntries(Object.entries(draft.variants).filter(([p, v]) => draft.platforms.includes(p as PlatformId) && v?.caption.trim())),
    hashtags: draft.hashtags,
    platforms: draft.platforms,
    mediaAssetIds: draft.mediaAssetIds,
    designId: draft.designId,
    videoId: draft.videoId,
    scheduledAt,
  };

  const keepsApproval = intent === "save" && existing?.status === "approved";
  if (intent === "approve" || intent === "publish" || keepsApproval) await assertPublishable(workspace.id, draft);
  if (intent === "review" && draft.platforms.length === 0) throw new UserFacingError("Pick at least one platform before sending it for review.");
  if ((intent === "approve" || keepsApproval) && !scheduledAt) throw new UserFacingError("Pick a date and time, or publish it now.");
  if ((intent === "approve" || keepsApproval) && scheduledAt && scheduledAt.getTime() < Date.now() - 60_000) throw new UserFacingError("That time has already passed. Pick a future time or publish now.");

  const status: PostStatus =
    intent === "review" ? "in_review" : intent === "unapprove" || !existing || existing.status === "failed" ? "draft" : existing.status;
  const post = existing ? await updatePost(workspace.id, existing.id, { ...fields, status }) : await createPost(workspace.id, { ...fields, status, createdBy: "owner" });

  if (!existing) await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "created", subjectType: "post", subjectId: post.id, summary: `Created post “${post.title}”` });
  if (intent === "review") await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "submitted", subjectType: "post", subjectId: post.id, summary: `Sent “${post.title}” for review` });

  let final = post;
  if (intent === "approve") final = await approvePost(workspace.id, post.id, user.id, { scheduledAt });
  if (intent === "publish") final = await approvePost(workspace.id, post.id, user.id, { publishNow: true });

  refresh(post.id);
  return toPostDTO(workspace.id, final);
});

export const reschedulePost = action(z.object({ id: z.string(), scheduledAt: IsoDate }), async ({ id, scheduledAt }, { workspace, user }) => {
  const post = await getPost(workspace.id, id);
  if (!post) throw new UserFacingError("This post no longer exists.");
  if (!EDITABLE_STATUSES.includes(post.status)) throw new UserFacingError("Published posts can't be moved.");
  const when = new Date(scheduledAt);
  if (post.status === "approved" && when.getTime() < Date.now() - 60_000) throw new UserFacingError("Approved posts can only move to a future time.");
  const updated = await updatePost(workspace.id, id, { scheduledAt: when });
  await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "rescheduled", subjectType: "post", subjectId: id, summary: `Moved “${post.title}” to ${when.toISOString()}` });
  refresh(id);
  return toPostDTO(workspace.id, updated);
});

export const duplicatePostAction = action(z.object({ id: z.string() }), async ({ id }, { workspace, user }) => {
  const copy = await duplicatePost(workspace.id, id);
  if (!copy) throw new UserFacingError("This post no longer exists.");
  await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "duplicated", subjectType: "post", subjectId: copy.id, summary: `Duplicated “${copy.title}”` });
  refresh();
  return { id: copy.id };
});

export const deletePostAction = action(z.object({ id: z.string() }), async ({ id }, { workspace, user }) => {
  const post = await getPost(workspace.id, id);
  if (!post) return null;
  if (post.status === "publishing") throw new UserFacingError("Wait for publishing to finish before deleting.");
  await deletePost(workspace.id, id);
  await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "deleted", subjectType: "post", subjectId: id, summary: `Deleted post “${post.title}”` });
  refresh();
  return null;
});

export const retryPublish = action(z.object({ id: z.string() }), async ({ id }, { workspace, user }) => {
  const post = await getPost(workspace.id, id);
  if (!post) throw new UserFacingError("This post no longer exists.");
  if (post.status !== "failed") throw new UserFacingError("Only failed posts can be retried.");
  await enqueue(JOBS.postPublish, { workspaceId: workspace.id, postId: id }, { singletonKey: `publish:${id}` });
  await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "retried", subjectType: "post", subjectId: id, summary: `Retried publishing “${post.title}”` });
  refresh(id);
  return null;
});

export const fetchPost = action(z.object({ id: z.string() }), async ({ id }, { workspace }) => {
  const post = await getPost(workspace.id, id);
  return post ? toPostDTO(workspace.id, post) : null;
});

export const fetchLinkables = action(z.object({}), async (_input, { workspace }) => listLinkables(workspace.id));
