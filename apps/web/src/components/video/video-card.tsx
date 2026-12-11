"use client";

/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useRef } from "react";
import { formatDistanceToNow } from "date-fns";
import { Bot, Clapperboard, Copy, Download, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { VideoSummaryDTO } from "@/features/videos/dto";
import { cn, formatDuration } from "@/lib/utils";
import { RenderStatusBadge } from "./render-status";

const ASPECT_RATIO: Record<string, string> = { "9:16": "9 / 16", "1:1": "1 / 1", "4:5": "4 / 5", "16:9": "16 / 9" };

export function VideoCard({ video, onRename, onDuplicate, onDelete }: { video: VideoSummaryDTO; onRename: () => void; onDuplicate: () => void; onDelete: () => void }) {
  const preview = useRef<HTMLVideoElement>(null);
  const playable = video.renderStatus === "ready" && video.renderUrl;

  return (
    <div
      className="group glass relative flex flex-col overflow-hidden rounded-[var(--radius-lg)] transition-all duration-300 hover:-translate-y-0.5 hover:border-white/15 hover:shadow-[0_20px_60px_-20px_rgb(139_124_255/0.45)]"
      onMouseEnter={() => void preview.current?.play().catch(() => {})}
      onMouseLeave={() => {
        if (!preview.current) return;
        preview.current.pause();
        preview.current.currentTime = 0;
      }}
    >
      <Link href={`/videos/${video.id}`} className="relative block aspect-[4/3] overflow-hidden bg-[#07080f]">
        {video.posterUrl && <img src={video.posterUrl} alt="" aria-hidden className="absolute inset-0 size-full scale-110 object-cover opacity-40 blur-2xl" />}
        <div className="absolute inset-0 grid place-items-center p-4">
          <div className="relative h-full max-w-full overflow-hidden rounded-lg shadow-2xl ring-1 ring-white/10" style={{ aspectRatio: ASPECT_RATIO[video.aspect] ?? "9 / 16" }}>
            {video.posterUrl ? (
              <img src={video.posterUrl} alt={video.name} className="size-full object-cover" />
            ) : (
              <div className="grid size-full place-items-center bg-aurora-soft">
                <Clapperboard className="size-6 text-fg-muted" />
              </div>
            )}
            {playable && (
              <video ref={preview} src={video.renderUrl!} muted loop playsInline preload="none" className="absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
            )}
          </div>
        </div>
        <div className="absolute top-3 left-3 flex gap-1.5">
          <RenderStatusBadge state={video} />
        </div>
        <span className="absolute right-3 bottom-3 rounded-md bg-black/60 px-1.5 py-0.5 font-mono text-[11px] text-white backdrop-blur">{formatDuration(video.duration)}</span>
      </Link>

      <div className="flex items-start gap-2 p-4">
        <div className="min-w-0 flex-1">
          <Link href={`/videos/${video.id}`} className="block truncate text-[14px] font-medium hover:text-white">
            {video.name}
          </Link>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-fg-subtle">
            <Badge tone="neutral" className="font-mono">{video.aspect}</Badge>
            {video.createdBy === "riavelon" && (
              <Badge tone="primary">
                <Bot /> Riavelon
              </Badge>
            )}
            {video.assignment && (
              <Link href={`/assignments/${video.assignment.id}`} className="font-mono text-[11px] text-accent hover:underline">
                #{video.assignment.number}
              </Link>
            )}
            <span suppressHydrationWarning>· {formatDistanceToNow(new Date(video.updatedAt), { addSuffix: true })}</span>
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Video actions" className={cn("opacity-60 group-hover:opacity-100")}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={onRename}>
              <Pencil /> Rename
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onDuplicate}>
              <Copy /> Duplicate
            </DropdownMenuItem>
            {video.renderUrl && (
              <DropdownMenuItem asChild>
                <a href={`${video.renderUrl}?download=1`} download={`${video.name}.mp4`}>
                  <Download /> Download MP4
                </a>
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem destructive onSelect={onDelete}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
