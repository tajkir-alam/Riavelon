import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { verifyRenderToken } from "@riavelon/core/render-token";
import { getVideo } from "@riavelon/core/repos/videos";
import { VideoRenderer } from "./video-renderer";

export const metadata: Metadata = { title: "Render", robots: { index: false, follow: false } };

export default async function RenderVideoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ token?: string }> }) {
  const [{ id }, { token }] = await Promise.all([params, searchParams]);
  const target = token ? await verifyRenderToken(token) : null;
  if (!target || target.kind !== "video" || target.id !== id) notFound();
  const video = await getVideo(target.workspaceId, id);
  if (!video) notFound();
  return <VideoRenderer project={video.project} token={token!} />;
}
