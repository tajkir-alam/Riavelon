import type { Metadata } from "next";
import { listVideos } from "@riavelon/core/repos/videos";
import { VideoGallery } from "@/components/video/video-gallery";
import { Page } from "@/components/ui";
import { toVideoSummary } from "@/features/videos/dto";
import { assignmentNumbers } from "@/features/videos/queries";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Video Editor" };

export default async function VideosPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const { workspace } = await requireWorkspace();
  const [videos, params] = await Promise.all([listVideos(workspace.id), searchParams]);
  const numbers = await assignmentNumbers(workspace.id, videos.map((v) => v.assignmentId));
  return (
    <Page>
      <VideoGallery videos={videos.map((v) => toVideoSummary(v, numbers.get(v.assignmentId ?? "")))} openNew={params.new === "1"} />
    </Page>
  );
}
