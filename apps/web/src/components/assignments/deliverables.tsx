/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { Clapperboard, ExternalLink, FileText, Loader2, Palette, PenSquare } from "lucide-react";
import type { Design, Post, Video } from "@riavelon/core/db/schema";
import { PostReviewCard } from "@/components/posts/post-review-card";
import type { AssetDTO } from "@/features/assets/dto";
import type { DocumentDeliverable } from "@/features/assignments/queries";
import type { PostDTO } from "@/features/posts/dto";
import { DocumentCard } from "./document-card";

export type DeliverableSet = {
  posts: Post[];
  postCards: PostDTO[];
  designs: Design[];
  videos: Video[];
  documents: DocumentDeliverable[];
  assets: Record<string, AssetDTO>;
};

export function deliverableCount(set: Pick<DeliverableSet, "posts" | "designs" | "videos" | "documents">) {
  return set.posts.length + set.designs.length + set.videos.length + set.documents.length;
}

export function Deliverables({ set }: { set: DeliverableSet }) {
  return (
    <div className="flex flex-col gap-6">
      {set.posts.length > 0 && (
        <Group icon={<PenSquare />} title="Posts" count={set.posts.length}>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {set.postCards.map((post) => (
              <PostReviewCard key={post.id} post={post} />
            ))}
          </div>
        </Group>
      )}
      {set.designs.length > 0 && (
        <Group icon={<Palette />} title="Graphics" count={set.designs.length}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {set.designs.map((design) => (
              <Link key={design.id} href={`/studio/${design.id}`} className="group glass overflow-hidden rounded-2xl transition-all hover:-translate-y-0.5 hover:border-border-strong">
                <DesignPreview design={design} assets={set.assets} />
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <span className="truncate text-[12.5px] font-medium">{design.name}</span>
                  <ExternalLink className="size-3.5 shrink-0 text-fg-subtle opacity-0 transition-opacity group-hover:opacity-100" />
                </div>
              </Link>
            ))}
          </div>
        </Group>
      )}
      {set.videos.length > 0 && (
        <Group icon={<Clapperboard />} title="Videos" count={set.videos.length}>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {set.videos.map((video) => (
              <div key={video.id} className="glass overflow-hidden rounded-2xl">
                <VideoPreview video={video} assets={set.assets} />
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <span className="truncate text-[12.5px] font-medium">{video.name}</span>
                  <Link href={`/videos/${video.id}`} className="text-[12px] text-accent hover:underline">
                    Open editor
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </Group>
      )}
      {set.documents.length > 0 && (
        <Group icon={<FileText />} title="Documents" count={set.documents.length}>
          <div className="flex flex-col gap-3">
            {set.documents.map((doc) => (
              <DocumentCard key={doc.id} title={doc.title} markdown={doc.markdown} />
            ))}
          </div>
        </Group>
      )}
    </div>
  );
}

function Group({ icon, title, count, children }: { icon: React.ReactNode; title: string; count: number; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-fg-muted [&_svg]:size-4">
        {icon}
        {title}
        <span className="font-mono text-[11px] text-fg-subtle">{count}</span>
      </h3>
      {children}
    </section>
  );
}

function Rendering({ label = "Rendering…" }: { label?: string }) {
  return (
    <div className="shimmer grid size-full place-items-center">
      <span className="inline-flex items-center gap-2 text-[12px] text-fg-muted">
        <Loader2 className="size-3.5 animate-spin" />
        {label}
      </span>
    </div>
  );
}

export function DesignPreview({ design, assets }: { design: Design; assets: Record<string, AssetDTO> }) {
  const render = design.renderAssetId ? assets[design.renderAssetId] : undefined;
  const ratio = `${design.document.width} / ${design.document.height}`;
  return (
    <div className="bg-checker relative w-full overflow-hidden" style={{ aspectRatio: ratio }}>
      {render ? <img src={render.url} alt={design.name} className="size-full object-contain" loading="lazy" /> : <Rendering />}
    </div>
  );
}

export function VideoPreview({ video, assets }: { video: Video; assets: Record<string, AssetDTO> }) {
  const render = video.renderAssetId ? assets[video.renderAssetId] : undefined;
  const poster = video.posterAssetId ? assets[video.posterAssetId] : undefined;
  const ratio = `${video.project.width} / ${video.project.height}`;
  return (
    <div className="relative mx-auto max-h-[460px] w-full overflow-hidden bg-black" style={{ aspectRatio: ratio }}>
      {render ? (
        <video src={render.url} poster={poster?.url} controls playsInline preload="metadata" className="size-full object-contain" />
      ) : video.renderStatus === "failed" ? (
        <div className="grid size-full place-items-center p-4 text-center text-[12px] text-danger">Render failed{video.renderError ? `: ${video.renderError}` : ""}</div>
      ) : (
        <Rendering label={video.renderStatus === "rendering" ? `Rendering ${Math.round((video.renderProgress ?? 0) * 100)}%` : "Queued for rendering…"} />
      )}
    </div>
  );
}
