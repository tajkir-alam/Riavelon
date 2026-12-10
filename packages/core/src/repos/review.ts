import { logActivity } from "../activity";
import { enqueue, JOBS } from "../queue";
import { getPost, updatePost } from "./posts";

/** Owner approves a single post. A past or missing time means "publish now" only when asked. */
export async function approvePost(workspaceId: string, postId: string, userId: string, options: { publishNow?: boolean; scheduledAt?: Date | null } = {}) {
  const post = await getPost(workspaceId, postId);
  if (!post) throw new Error("Post not found");
  const scheduledAt = options.publishNow ? new Date() : options.scheduledAt !== undefined ? options.scheduledAt : post.scheduledAt;
  const updated = await updatePost(workspaceId, postId, { status: "approved", scheduledAt, reviewNote: null });
  await logActivity({ workspaceId, actor: "user", userId, verb: "approved", subjectType: "post", subjectId: postId, summary: `Approved post “${post.title}”` });
  if (options.publishNow) await enqueue(JOBS.postPublish, { workspaceId, postId }, { singletonKey: `publish:${postId}` });
  return updated;
}
