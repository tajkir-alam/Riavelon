import { logActivity } from "../activity";
import type { Asset, Post } from "../db/schema";
import { PLATFORMS, type PlatformId, type PublishResult } from "../domain";
import { logger } from "../logger";
import { getAssets } from "../repos/assets";
import { createChannel, getChannelWithCredentials, listChannelsWithCredentials, markChannel, replaceChannelCredentials, type ChannelSummary, type ChannelWithCredentials } from "../repos/channels";
import { getDesign } from "../repos/designs";
import { notify } from "../repos/inbox";
import { claimPostForPublishing, getPost, updatePost } from "../repos/posts";
import { getVideo } from "../repos/videos";
import { storage } from "../storage";
import { ADAPTERS_INFO, encodeChannelPlatform, parseChannelPlatform, type AdapterId } from "./catalog";
import { PublishError } from "./http";
import { getAdapter, parseCredentials } from "./registry";
import { composeText, measureText, textLimit } from "./text";
import type { PublishMedia, VerifyOutcome } from "./types";

const MEDIA_URL_TTL = 60 * 60 * 24;

export type PublishSummary = {
  status: "published" | "failed" | "skipped";
  results: PublishResult[];
  /** True when at least one failure is worth retrying (network, rate limit, platform outage). */
  retryable: boolean;
  reason?: string;
};

function toMedia(asset: Asset): PublishMedia {
  let bytes: Promise<Buffer> | null = null;
  return {
    id: asset.id,
    kind: asset.kind === "video" ? "video" : "image",
    mime: asset.mime,
    name: asset.name,
    size: asset.size,
    width: asset.width,
    height: asset.height,
    duration: asset.duration,
    url: () => storage().publicUrl(asset.storageKey, MEDIA_URL_TTL),
    bytes: () => (bytes ??= storage().getBuffer(asset.storageKey)),
  };
}

/** The post's own media first, then the linked design/video render when it isn't already attached. */
export async function collectPostMedia(post: Post): Promise<PublishMedia[]> {
  const ids = [...post.mediaAssetIds];
  const [design, video] = await Promise.all([
    post.designId ? getDesign(post.workspaceId, post.designId) : null,
    post.videoId ? getVideo(post.workspaceId, post.videoId) : null,
  ]);
  if (design?.renderAssetId && !ids.includes(design.renderAssetId)) ids.push(design.renderAssetId);
  if (video?.renderAssetId && video.renderStatus === "ready" && !ids.includes(video.renderAssetId)) ids.push(video.renderAssetId);

  const assets = await getAssets(post.workspaceId, ids);
  const byId = new Map(assets.map((a) => [a.id, a]));
  return ids
    .map((id) => byId.get(id))
    .filter((a): a is Asset => !!a && a.status === "ready" && (a.kind === "image" || a.kind === "video"))
    .map(toMedia);
}

function preflight(adapterId: AdapterId, platform: PlatformId, text: string, media: PublishMedia[]) {
  const info = ADAPTERS_INFO[adapterId];
  const label = PLATFORMS[platform].label;
  if (info.media.required && media.length === 0) throw new PublishError(`${label} posts need an image or video.`);
  if (!info.media.video && media.some((m) => m.kind === "video")) throw new PublishError(`${info.label} can't publish videos from Riavelon.`);
  if (!text.trim() && media.length === 0) throw new PublishError(`The ${label} post is empty.`);
  const length = measureText(text, platform);
  const limit = textLimit(platform, media.length);
  if (length > limit) throw new PublishError(`The ${label} text is ${length}/${limit} characters. Shorten it and publish again.`);
}

function errorMessage(error: unknown) {
  if (error instanceof PublishError) return error.message;
  return "Unexpected error while publishing. Riavelon logged the details.";
}

/** Publishes an approved post to every connected channel for its platforms. Safe to retry: channels that already succeeded are skipped. */
export async function publishPostNow(workspaceId: string, postId: string, options: { signal?: AbortSignal; now?: Date } = {}): Promise<PublishSummary> {
  const now = options.now ?? new Date();
  const current = await getPost(workspaceId, postId);
  if (!current) return { status: "skipped", results: [], retryable: false, reason: "Post not found" };
  if (current.status === "published") return { status: "skipped", results: current.results, retryable: false, reason: "Already published" };
  if (current.status === "approved" && current.scheduledAt && current.scheduledAt.getTime() > now.getTime() + 60_000) {
    return { status: "skipped", results: current.results, retryable: false, reason: "Not due yet" };
  }

  const wasFailed = current.status === "failed";
  const post = await claimPostForPublishing(workspaceId, postId);
  if (!post) return { status: "skipped", results: current.results, retryable: false, reason: `Post is ${current.status}` };

  const [channels, media] = await Promise.all([listChannelsWithCredentials(workspaceId), collectPostMedia(post)]);
  const done = new Map(post.results.filter((r) => r.ok).map((r) => [r.channelId, r]));
  const results: PublishResult[] = [...done.values()];
  const manualHandOffs: { platform: PlatformId; text: string }[] = [];
  let retryable = false;

  for (const platform of post.platforms) {
    const targets = channels.filter((c) => parseChannelPlatform(c.platform)?.platform === platform);
    if (targets.length === 0) {
      results.push({ channelId: `none:${platform}`, platform, ok: false, error: `No ${PLATFORMS[platform].label} channel is connected. Connect one in Settings → Channels.`, at: Date.now() });
      continue;
    }
    for (const channel of targets) {
      if (done.has(channel.id)) continue;
      const result = await publishToChannel(post, channel, platform, media, options.signal);
      if (!result.ok && result.transient) retryable = true;
      if (result.ok && result.manual) manualHandOffs.push({ platform, text: result.text });
      results.push(result.result);
    }
  }

  const failed = results.filter((r) => !r.ok);
  const status = failed.length === 0 ? "published" : "failed";
  await updatePost(workspaceId, postId, { status, results, ...(status === "published" ? { publishedAt: new Date() } : {}) });

  const platformsLabel = post.platforms.map((p) => PLATFORMS[p].label).join(", ");
  if (status === "published") {
    await logActivity({ workspaceId, actor: "system", verb: "published", subjectType: "post", subjectId: postId, summary: `Published “${post.title}” to ${platformsLabel}` });
  } else {
    await logActivity({ workspaceId, actor: "system", verb: "publish_failed", subjectType: "post", subjectId: postId, summary: `Publishing “${post.title}” failed on ${failed.map((f) => (f.platform in PLATFORMS ? PLATFORMS[f.platform as PlatformId].label : f.platform)).join(", ")}` });
    if (!wasFailed) {
      await notify(workspaceId, {
        kind: "failure",
        title: `Couldn't publish “${post.title}”`,
        body: `${failed.map((f) => `• ${f.error}`).join("\n")}${retryable ? "\n\nRiavelon will retry automatically." : ""}`,
        href: `/posts/${postId}`,
        assignmentId: post.assignmentId,
      });
    }
  }

  for (const handOff of manualHandOffs) {
    await notify(workspaceId, {
      kind: "info",
      title: `Ready for you to post on ${PLATFORMS[handOff.platform].label}: “${post.title}”`,
      body: `${handOff.text}${media.length ? `\n\nMedia: ${media.map((m) => m.name).join(", ")} (download from the post).` : ""}`,
      href: `/posts/${postId}`,
      assignmentId: post.assignmentId,
    });
  }

  return { status, results, retryable };
}

async function publishToChannel(post: Post, channel: ChannelWithCredentials, platform: PlatformId, media: PublishMedia[], signal?: AbortSignal) {
  const parsed = parseChannelPlatform(channel.platform)!;
  const adapter = getAdapter(parsed.adapter);
  const text = composeText(post, platform);
  const items = media.slice(0, adapter.media.maxItems);
  const base = { channelId: channel.id, platform, at: Date.now() };
  try {
    preflight(parsed.adapter, platform, text, items);
    const outcome = await adapter.publish({
      credentials: channel.credentials,
      text,
      media: items,
      platform,
      handle: channel.handle,
      post: { id: post.id, title: post.title, hashtags: post.hashtags },
      idempotencyKey: `${post.id}:${channel.id}`,
      signal,
    });
    await markChannel(post.workspaceId, channel.id, { ok: true });
    const result: PublishResult = { ...base, ok: true, url: outcome.url, externalId: outcome.externalId ?? (outcome.manual ? "manual" : undefined), at: Date.now() };
    return { ok: true as const, manual: !!outcome.manual, text, result, transient: false };
  } catch (error) {
    const message = errorMessage(error);
    const transient = error instanceof PublishError ? error.transient : true;
    if (!(error instanceof PublishError)) logger.error({ err: error, postId: post.id, channelId: channel.id }, "unexpected publish error");
    if (!transient) await markChannel(post.workspaceId, channel.id, { ok: false, error: message });
    return { ok: false as const, manual: false, text, result: { ...base, ok: false, error: message, at: Date.now() } satisfies PublishResult, transient };
  }
}

/* ───────────────────────── Channel management ───────────────────────── */

export type ConnectChannelInput = { adapter: AdapterId; target?: PlatformId; credentials: Record<string, string>; replaceId?: string };

/** Validates and verifies credentials against the platform before storing them encrypted. */
export async function connectChannel(workspaceId: string, input: ConnectChannelInput, signal?: AbortSignal): Promise<ChannelSummary> {
  const info = ADAPTERS_INFO[input.adapter];
  const target = info.platform ?? input.target;
  if (!target) throw new PublishError("Pick the platform this channel posts to.");
  const credentials = parseCredentials(input.adapter, input.credentials);
  const verified = await getAdapter(input.adapter).verify(credentials, signal);
  const name = info.platform ? verified.name ?? verified.handle : `${PLATFORMS[target].label} · ${info.label}`;

  if (input.replaceId) {
    const replaced = await replaceChannelCredentials(workspaceId, input.replaceId, { name, handle: verified.handle, credentials });
    if (!replaced) throw new PublishError("That channel no longer exists.");
    return replaced;
  }
  return createChannel(workspaceId, { platform: encodeChannelPlatform(input.adapter, target), name, handle: verified.handle, credentials });
}

export async function testChannel(workspaceId: string, channelId: string, signal?: AbortSignal): Promise<VerifyOutcome> {
  const channel = await getChannelWithCredentials(workspaceId, channelId);
  const parsed = channel && parseChannelPlatform(channel.platform);
  if (!channel || !parsed) throw new PublishError("That channel no longer exists.");
  try {
    const outcome = await getAdapter(parsed.adapter).verify(channel.credentials, signal);
    await markChannel(workspaceId, channelId, { ok: true });
    return outcome;
  } catch (error) {
    const message = errorMessage(error);
    await markChannel(workspaceId, channelId, { ok: false, error: message });
    throw error instanceof PublishError ? error : new PublishError(message);
  }
}
