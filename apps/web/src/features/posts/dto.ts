import type { PostStatus } from "@riavelon/core/db/schema";
import type { PlatformId, PostVariants, PublishResult } from "@riavelon/core/domain";
import type { AssetDTO } from "@/features/assets/dto";

export type LinkedDesign = { id: string; name: string; render: AssetDTO | null };
export type LinkedVideo = { id: string; name: string; render: AssetDTO | null; poster: AssetDTO | null; renderStatus: "idle" | "queued" | "rendering" | "ready" | "failed" };

export type PostDTO = {
  id: string;
  title: string;
  caption: string;
  variants: PostVariants;
  hashtags: string[];
  platforms: PlatformId[];
  mediaAssetIds: string[];
  media: AssetDTO[];
  /** What actually goes out: attached media plus the linked design/video render. */
  previewMedia: AssetDTO[];
  design: LinkedDesign | null;
  video: LinkedVideo | null;
  status: PostStatus;
  scheduledAt: string | null;
  publishedAt: string | null;
  results: PublishResult[];
  reviewNote: string | null;
  rationale: string | null;
  createdBy: "owner" | "riavelon";
  assignment: { id: string; number: number; title: string } | null;
  createdAt: string;
  updatedAt: string;
};

export type PostDraft = {
  id?: string;
  title: string;
  caption: string;
  variants: PostVariants;
  hashtags: string[];
  platforms: PlatformId[];
  mediaAssetIds: string[];
  designId: string | null;
  videoId: string | null;
  scheduledAt: string | null;
};

export type PostIntent = "save" | "review" | "approve" | "publish" | "unapprove";

export const toDraft = (post: PostDTO): PostDraft => ({
  id: post.id,
  title: post.title,
  caption: post.caption,
  variants: post.variants,
  hashtags: post.hashtags,
  platforms: post.platforms,
  mediaAssetIds: post.mediaAssetIds,
  designId: post.design?.id ?? null,
  videoId: post.video?.id ?? null,
  scheduledAt: post.scheduledAt,
});
