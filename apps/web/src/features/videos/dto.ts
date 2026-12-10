import type { Video } from "@riavelon/core/db/schema";
import { aspectOf, projectDuration, type VideoProject } from "@riavelon/core/video";

export type VideoRenderState = {
  renderStatus: Video["renderStatus"];
  renderProgress: number;
  renderError: string | null;
  renderUrl: string | null;
  posterUrl: string | null;
  renderedAt: string | null;
};

export type VideoSummaryDTO = VideoRenderState & {
  id: string;
  name: string;
  aspect: string;
  duration: number;
  createdBy: Video["createdBy"];
  assignment: { id: string; number: number } | null;
  updatedAt: string;
};

export type VideoDTO = VideoSummaryDTO & { project: VideoProject };

const assetUrl = (id: string | null) => (id ? `/api/assets/${id}` : null);

export const toRenderState = (v: Video): VideoRenderState => ({
  renderStatus: v.renderStatus,
  renderProgress: v.renderProgress,
  renderError: v.renderError,
  renderUrl: assetUrl(v.renderAssetId),
  posterUrl: assetUrl(v.posterAssetId),
  renderedAt: v.renderedAt?.toISOString() ?? null,
});

export const toVideoSummary = (v: Video, assignmentNumber?: number): VideoSummaryDTO => ({
  ...toRenderState(v),
  id: v.id,
  name: v.name,
  aspect: aspectOf(v.project).id,
  duration: projectDuration(v.project),
  createdBy: v.createdBy,
  assignment: v.assignmentId && assignmentNumber ? { id: v.assignmentId, number: assignmentNumber } : null,
  updatedAt: v.updatedAt.toISOString(),
});

export const toVideoDTO = (v: Video, assignmentNumber?: number): VideoDTO => ({ ...toVideoSummary(v, assignmentNumber), project: v.project });
