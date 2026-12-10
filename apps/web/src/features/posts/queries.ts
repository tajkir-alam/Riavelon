import "server-only";
import { and, eq, inArray } from "@riavelon/core/db/orm";
import { db, schema } from "@riavelon/core/db";
import type { Asset, Post } from "@riavelon/core/db/schema";
import type { PlatformId } from "@riavelon/core/domain";
import { parseChannelPlatform } from "@riavelon/core/publishing";
import { getAssets } from "@riavelon/core/repos/assets";
import { listChannels } from "@riavelon/core/repos/channels";
import { getDesigns, listDesigns } from "@riavelon/core/repos/designs";
import { getVideos, listVideos } from "@riavelon/core/repos/videos";
import { toAssetDTO, type AssetDTO } from "@/features/assets/dto";
import type { LinkedDesign, LinkedVideo, PostDTO } from "./dto";

const unique = (ids: (string | null | undefined)[]) => [...new Set(ids.filter((id): id is string => !!id))];

export async function toPostDTOs(workspaceId: string, posts: Post[]): Promise<PostDTO[]> {
  if (!posts.length) return [];
  const [designs, videos, assignments] = await Promise.all([
    getDesigns(workspaceId, unique(posts.map((p) => p.designId))),
    getVideos(workspaceId, unique(posts.map((p) => p.videoId))),
    (() => {
      const ids = unique(posts.map((p) => p.assignmentId));
      return ids.length
        ? db.query.assignments.findMany({ where: and(eq(schema.assignments.workspaceId, workspaceId), inArray(schema.assignments.id, ids)), columns: { id: true, number: true, title: true } })
        : Promise.resolve([]);
    })(),
  ]);
  const assets = await getAssets(
    workspaceId,
    unique([...posts.flatMap((p) => p.mediaAssetIds), ...designs.map((d) => d.renderAssetId), ...videos.flatMap((v) => [v.renderAssetId, v.posterAssetId])]),
  );
  const assetById = new Map<string, Asset>(assets.filter((a) => a.status === "ready").map((a) => [a.id, a]));
  const dto = (id: string | null | undefined): AssetDTO | null => {
    const asset = id ? assetById.get(id) : undefined;
    return asset ? toAssetDTO(asset) : null;
  };
  const designById = new Map(designs.map((d) => [d.id, { id: d.id, name: d.name, render: dto(d.renderAssetId) } satisfies LinkedDesign]));
  const videoById = new Map(
    videos.map((v) => [v.id, { id: v.id, name: v.name, render: v.renderStatus === "ready" ? dto(v.renderAssetId) : null, poster: dto(v.posterAssetId), renderStatus: v.renderStatus } satisfies LinkedVideo]),
  );
  const assignmentById = new Map(assignments.map((a) => [a.id, a]));

  return posts.map((p) => {
    const media = p.mediaAssetIds.map(dto).filter((a): a is AssetDTO => !!a);
    const design = p.designId ? designById.get(p.designId) ?? null : null;
    const video = p.videoId ? videoById.get(p.videoId) ?? null : null;
    const previewMedia = [...media];
    for (const extra of [design?.render, video?.render]) if (extra && !previewMedia.some((m) => m.id === extra.id)) previewMedia.push(extra);
    return {
      id: p.id,
      title: p.title,
      caption: p.caption,
      variants: p.variants,
      hashtags: p.hashtags,
      platforms: p.platforms,
      mediaAssetIds: p.mediaAssetIds,
      media,
      previewMedia,
      design,
      video,
      status: p.status,
      scheduledAt: p.scheduledAt?.toISOString() ?? null,
      publishedAt: p.publishedAt?.toISOString() ?? null,
      results: p.results,
      reviewNote: p.reviewNote,
      rationale: p.rationale,
      createdBy: p.createdBy,
      assignment: p.assignmentId ? assignmentById.get(p.assignmentId) ?? null : null,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    };
  });
}

export async function toPostDTO(workspaceId: string, post: Post): Promise<PostDTO> {
  const [dto] = await toPostDTOs(workspaceId, [post]);
  return dto;
}

export async function connectedPlatforms(workspaceId: string): Promise<PlatformId[]> {
  const channels = await listChannels(workspaceId);
  return unique(channels.map((c) => parseChannelPlatform(c.platform)?.platform)) as PlatformId[];
}

export async function listLinkables(workspaceId: string): Promise<{ designs: LinkedDesign[]; videos: LinkedVideo[] }> {
  const [designs, videos] = await Promise.all([listDesigns(workspaceId, 60), listVideos(workspaceId, 60)]);
  const assets = await getAssets(workspaceId, unique([...designs.map((d) => d.renderAssetId), ...videos.flatMap((v) => [v.renderAssetId, v.posterAssetId])]));
  const byId = new Map(assets.map((a) => [a.id, toAssetDTO(a)]));
  const get = (id: string | null) => (id ? byId.get(id) ?? null : null);
  return {
    designs: designs.map((d) => ({ id: d.id, name: d.name, render: get(d.renderAssetId) })),
    videos: videos.map((v) => ({ id: v.id, name: v.name, render: v.renderStatus === "ready" ? get(v.renderAssetId) : null, poster: get(v.posterAssetId), renderStatus: v.renderStatus })),
  };
}
