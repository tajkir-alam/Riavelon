import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAssets } from "@riavelon/core/repos/assets";
import { getVideo } from "@riavelon/core/repos/videos";
import { projectAssetIds } from "@riavelon/core/video";
import { VideoEditor } from "@/components/video/editor/video-editor";
import { toAssetDTO } from "@/features/assets/dto";
import { toVideoDTO } from "@/features/videos/dto";
import { assignmentNumbers, getBrandKit } from "@/features/videos/queries";
import { requireWorkspace } from "@/server/session";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ workspace }, { id }] = await Promise.all([requireWorkspace(), params]);
  const video = await getVideo(workspace.id, id);
  return { title: video ? `${video.name} · Video Editor` : "Video Editor" };
}

export default async function VideoEditorPage({ params }: Props) {
  const [{ workspace }, { id }] = await Promise.all([requireWorkspace(), params]);
  const video = await getVideo(workspace.id, id);
  if (!video) notFound();

  const [assets, kit, numbers] = await Promise.all([
    getAssets(workspace.id, projectAssetIds(video.project)),
    getBrandKit(workspace.id),
    assignmentNumbers(workspace.id, [video.assignmentId]),
  ]);
  const palette = [...new Set([kit.colors.primary, kit.colors.secondary, kit.colors.accent, kit.colors.dark, kit.colors.light, "#FFFFFF", "#000000"].map((c) => c.toUpperCase()))];

  return (
    <VideoEditor
      video={toVideoDTO(video, numbers.get(video.assignmentId ?? ""))}
      assets={assets.map(toAssetDTO)}
      brand={{ palette, headingFont: kit.fonts.heading }}
    />
  );
}
