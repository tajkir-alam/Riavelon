/* eslint-disable @next/next/no-img-element */
import { FileAudio, Play } from "lucide-react";
import type { AssetDTO } from "@/features/assets/dto";
import { cn, formatDuration } from "@/lib/utils";

export function AssetThumb({ asset, className, fit = "cover" }: { asset: Pick<AssetDTO, "kind" | "url" | "name" | "duration">; className?: string; fit?: "cover" | "contain" }) {
  return (
    <div className={cn("relative overflow-hidden bg-checker", className)}>
      {asset.kind === "image" && <img src={asset.url} alt={asset.name} loading="lazy" className={cn("size-full", fit === "cover" ? "object-cover" : "object-contain")} />}
      {asset.kind === "video" && (
        <>
          <video src={`${asset.url}#t=0.5`} preload="metadata" muted playsInline className={cn("size-full", fit === "cover" ? "object-cover" : "object-contain")} />
          <span className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded-md bg-black/60 px-1.5 py-0.5 font-mono text-[10px] text-white backdrop-blur">
            <Play className="size-2.5 fill-current" />
            {asset.duration ? formatDuration(asset.duration) : "video"}
          </span>
        </>
      )}
      {asset.kind === "audio" && (
        <div className="grid size-full place-items-center bg-gradient-to-br from-primary/25 to-accent/15">
          <FileAudio className="size-7 text-fg-muted" />
          {asset.duration ? <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/60 px-1.5 py-0.5 font-mono text-[10px]">{formatDuration(asset.duration)}</span> : null}
        </div>
      )}
    </div>
  );
}
