import { logger } from "@riavelon/core/logger";
import type { JobPayload, JOBS } from "@riavelon/core/queue";
import { publishPostNow } from "@riavelon/core/services/publishing";

export class RetryablePublishError extends Error {
  name = "RetryablePublishError";
}

/** Permanent failures are recorded on the post and in the Inbox; only transient ones are thrown back to pg-boss for a retry. */
export async function publishPost({ workspaceId, postId }: JobPayload<typeof JOBS.postPublish>, signal: AbortSignal): Promise<void> {
  const summary = await publishPostNow(workspaceId, postId, { signal });
  const log = logger.child({ workspaceId, postId });
  if (summary.status === "skipped") {
    log.info({ reason: summary.reason }, "publish skipped");
    return;
  }
  const failed = summary.results.filter((r) => !r.ok);
  if (summary.status === "published") log.info({ channels: summary.results.length }, "post published");
  else log.warn({ failed: failed.map((f) => ({ platform: f.platform, error: f.error })), retryable: summary.retryable }, "post publish failed");
  if (summary.retryable) throw new RetryablePublishError(`Transient failure on ${failed.map((f) => f.platform).join(", ")}`);
}
