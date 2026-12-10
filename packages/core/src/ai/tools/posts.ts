import { z } from "zod";
import { PLATFORM_IDS, PLATFORMS, type PlatformId, type PostVariants } from "../../domain";
import type { Post } from "../../db/schema";
import { getAssets } from "../../repos/assets";
import { addDeliverables } from "../../repos/assignments";
import { getDesign } from "../../repos/designs";
import { createPost, getPost, listPosts, updatePost } from "../../repos/posts";
import { getVideo } from "../../repos/videos";
import { validatePostText } from "../../publishing";
import { defineTool, requireAssignment, ToolError, type AgentContext } from "../tool";

const platform = z.enum(PLATFORM_IDS);

const postFields = {
  title: z.string().min(3).max(100).describe("Internal name, e.g. 'Pumpkin latte launch, teaser'"),
  caption: z.string().min(1).max(5000).describe("Base caption used on every platform without its own variant. No hashtags here."),
  variants: z.partialRecord(platform, z.string().min(1).max(5000)).optional().describe("Platform-specific captions where the base caption doesn't fit (length, tone, format)."),
  hashtags: z.array(z.string().max(60)).max(30).optional().describe("Without the # sign"),
  platforms: z.array(platform).min(1),
  mediaAssetIds: z.array(z.string()).max(10).optional().describe("Images or one video from the asset library"),
  designId: z.string().optional().describe("A design you created; its render is attached as the image"),
  videoId: z.string().optional().describe("A video you created; its render is attached"),
  scheduledAt: z.iso.datetime({ offset: true }).optional().describe("When to publish, ISO 8601 with offset. Omit when the brief says to publish as soon as approved (approval then publishes it right away) or to leave it unscheduled."),
  rationale: z.string().max(600).optional().describe("One or two sentences for the owner: why this post, why this time."),
};

/** Same composition and limits the publisher uses, so a post Riavelon creates can't fail on length later. */
function checkLimits(caption: string, variants: PostVariants, hashtags: string[], platforms: PlatformId[], mediaCount: number) {
  const problems = validatePostText({ caption, variants, hashtags, platforms }, mediaCount);
  if (problems.length) throw new ToolError(`${problems.map((p) => p.message).join(" ")} Fix the text for that platform (usually a shorter variant).`);
}

const mediaCountOf = (input: { mediaAssetIds?: string[] | null; designId?: string | null; videoId?: string | null }) =>
  Math.max(input.mediaAssetIds?.length ?? 0, input.designId || input.videoId ? 1 : 0);

async function checkMedia(ctx: AgentContext, input: { mediaAssetIds?: string[]; designId?: string; videoId?: string; platforms: PlatformId[] }) {
  if (input.mediaAssetIds?.length) {
    const found = await getAssets(ctx.workspaceId, input.mediaAssetIds);
    const missing = input.mediaAssetIds.filter((id) => !found.some((a) => a.id === id));
    if (missing.length) throw new ToolError(`Unknown asset ids: ${missing.join(", ")}`);
    if (found.some((a) => a.kind === "audio")) throw new ToolError("Audio files cannot be attached to posts directly. Put them in a video.");
  }
  if (input.designId && !(await getDesign(ctx.workspaceId, input.designId))) throw new ToolError("Unknown designId.");
  if (input.videoId) {
    if (!(await getVideo(ctx.workspaceId, input.videoId))) throw new ToolError("Unknown videoId.");
    const noVideo = input.platforms.filter((p) => !PLATFORMS[p].supportsVideo);
    if (noVideo.length) throw new ToolError(`${noVideo.map((p) => PLATFORMS[p].label).join(", ")} cannot publish video here. Remove those platforms or use an image.`);
  }
}

function checkSchedule(value: string | undefined) {
  if (!value) return null;
  const at = new Date(value);
  if (at.getTime() < Date.now() + 5 * 60_000) throw new ToolError("scheduledAt must be at least 5 minutes in the future.");
  return at;
}

const toVariants = (v: Partial<Record<PlatformId, string>> | undefined): PostVariants =>
  Object.fromEntries(Object.entries(v ?? {}).map(([k, caption]) => [k, { caption: caption as string }]));

function summary(post: Post) {
  return { postId: post.id, status: post.status, platforms: post.platforms, scheduledAt: post.scheduledAt?.toISOString() ?? null };
}

export const createPostTool = defineTool({
  name: "create_post",
  description:
    "Create a social post draft as a deliverable of this assignment. One post can target several platforms with per-platform caption variants. Attach visuals with mediaAssetIds, designId or videoId. The post goes to the owner's review when you hand in.",
  schema: z.object(postFields),
  run: async (input, ctx) => {
    const a = requireAssignment(ctx);
    const variants = toVariants(input.variants);
    const hashtags = input.hashtags ?? [];
    checkLimits(input.caption, variants, hashtags, input.platforms, mediaCountOf(input));
    await checkMedia(ctx, input);
    const post = await createPost(ctx.workspaceId, {
      title: input.title,
      caption: input.caption,
      variants,
      hashtags,
      platforms: input.platforms,
      mediaAssetIds: input.mediaAssetIds ?? [],
      designId: input.designId ?? null,
      videoId: input.videoId ?? null,
      scheduledAt: checkSchedule(input.scheduledAt),
      rationale: input.rationale ?? null,
      createdBy: "riavelon",
      assignmentId: a.id,
    });
    await addDeliverables(ctx.workspaceId, a.id, [{ kind: "post", id: post.id, title: post.title }]);
    return summary(post);
  },
});

export const updatePostTool = defineTool({
  name: "update_post",
  description: "Change a post you created (for revisions requested by the owner). Only pass the fields to change; variants you pass replace the existing variants.",
  schema: z.object(postFields).partial().extend({ postId: z.string() }),
  run: async ({ postId, ...patch }, ctx) => {
    const a = requireAssignment(ctx);
    const post = await getPost(ctx.workspaceId, postId);
    if (!post) throw new ToolError("Unknown postId.");
    if (post.status === "published" || post.status === "publishing") throw new ToolError("This post is already published and can't be changed.");
    const variants = patch.variants ? toVariants(patch.variants) : post.variants;
    const platforms = patch.platforms ?? post.platforms;
    const hashtags = patch.hashtags ?? post.hashtags;
    checkLimits(patch.caption ?? post.caption, variants, hashtags, platforms, mediaCountOf({ ...post, ...patch }));
    await checkMedia(ctx, { ...patch, platforms });
    const updated = await updatePost(ctx.workspaceId, postId, {
      ...(patch.title ? { title: patch.title } : {}),
      ...(patch.caption ? { caption: patch.caption } : {}),
      ...(patch.variants ? { variants } : {}),
      ...(patch.hashtags ? { hashtags } : {}),
      ...(patch.platforms ? { platforms } : {}),
      ...(patch.mediaAssetIds ? { mediaAssetIds: patch.mediaAssetIds } : {}),
      ...(patch.designId !== undefined ? { designId: patch.designId } : {}),
      ...(patch.videoId !== undefined ? { videoId: patch.videoId } : {}),
      ...(patch.scheduledAt ? { scheduledAt: checkSchedule(patch.scheduledAt) } : {}),
      ...(patch.rationale ? { rationale: patch.rationale } : {}),
      ...(post.status === "changes_requested" ? { status: "draft" as const } : {}),
    });
    if (!post.assignmentId || post.assignmentId === a.id) await addDeliverables(ctx.workspaceId, a.id, [{ kind: "post", id: post.id, title: updated.title }]);
    return summary(updated);
  },
});

export const listPostsTool = defineTool({
  name: "list_posts",
  description: "See the content calendar: posts scheduled in a date range (to avoid clashes and repetition), or recent posts of a given status.",
  schema: z.object({
    from: z.iso.datetime({ offset: true }).optional(),
    to: z.iso.datetime({ offset: true }).optional(),
    statuses: z.array(z.enum(["draft", "in_review", "changes_requested", "approved", "publishing", "published", "failed"])).optional(),
    limit: z.number().int().min(1).max(100).optional(),
  }),
  run: async ({ from, to, statuses, limit }, ctx) => {
    const posts = await listPosts(ctx.workspaceId, { from: from ? new Date(from) : undefined, to: to ? new Date(to) : undefined, statuses, limit: limit ?? 40 });
    if (!posts.length) return "No posts found.";
    return {
      posts: posts.map((p) => ({
        postId: p.id,
        title: p.title,
        status: p.status,
        platforms: p.platforms,
        scheduledAt: p.scheduledAt?.toISOString() ?? null,
        caption: p.caption.length > 220 ? `${p.caption.slice(0, 220)}…` : p.caption,
      })),
    };
  },
});

export const POST_TOOLS = [createPostTool, updatePostTool, listPostsTool];
