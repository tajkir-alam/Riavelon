import { AlertTriangle, CheckCircle2, Clock, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui";
import type { VideoRenderState } from "@/features/videos/dto";

export function RenderStatusBadge({ state }: { state: Pick<VideoRenderState, "renderStatus" | "renderProgress"> }) {
  switch (state.renderStatus) {
    case "queued":
      return (
        <Badge tone="warning" className="backdrop-blur">
          <Clock /> Queued
        </Badge>
      );
    case "rendering":
      return (
        <Badge tone="accent" className="backdrop-blur">
          <Loader2 className="animate-spin" /> Rendering {state.renderProgress}%
        </Badge>
      );
    case "ready":
      return (
        <Badge tone="success" className="backdrop-blur">
          <CheckCircle2 /> MP4 ready
        </Badge>
      );
    case "failed":
      return (
        <Badge tone="danger" className="backdrop-blur">
          <AlertTriangle /> Render failed
        </Badge>
      );
    default:
      return <Badge className="bg-black/40 backdrop-blur">Draft</Badge>;
  }
}
