"use client";

 
import { useState, useTransition } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Clapperboard, ImagePlus, Link2, Loader2, Palette, X } from "lucide-react";
import { toast } from "sonner";
import { AssetPicker } from "@/components/assets/asset-picker";
import { AssetThumb } from "@/components/assets/asset-thumb";
import { Badge, Button, EmptyState } from "@/components/ui";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { AssetDTO } from "@/features/assets/dto";
import { fetchLinkables } from "@/features/posts/actions";
import type { LinkedDesign, LinkedVideo } from "@/features/posts/dto";
import { cn } from "@/lib/utils";

type Props = {
  media: AssetDTO[];
  onMediaChange: (media: AssetDTO[]) => void;
  design: LinkedDesign | null;
  onDesignChange: (design: LinkedDesign | null) => void;
  video: LinkedVideo | null;
  onVideoChange: (video: LinkedVideo | null) => void;
  disabled?: boolean;
};

export function MediaField({ media, onMediaChange, design, onDesignChange, video, onVideoChange, disabled }: Props) {
  const [pickerOpen, setPickerOpen] = useState(false);

  const move = (index: number, delta: number) => {
    const next = [...media];
    const [item] = next.splice(index, 1);
    next.splice(Math.max(0, Math.min(next.length, index + delta)), 0, item);
    onMediaChange(next);
  };

  return (
    <div className="space-y-3">
      {media.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {media.map((asset, i) => (
            <div key={asset.id} className="group relative aspect-square overflow-hidden rounded-xl border border-border">
              <AssetThumb asset={asset} className="size-full" />
              <span className="absolute top-1.5 left-1.5 grid size-5 place-items-center rounded-md bg-black/60 font-mono text-[10px] text-white">{i + 1}</span>
              {!disabled && (
                <div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between opacity-0 transition-opacity group-hover:opacity-100">
                  <span className="flex gap-1">
                    <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="grid size-6 place-items-center rounded-md bg-black/65 text-white disabled:opacity-30" aria-label="Move earlier"><ChevronLeft className="size-3.5" /></button>
                    <button type="button" disabled={i === media.length - 1} onClick={() => move(i, 1)} className="grid size-6 place-items-center rounded-md bg-black/65 text-white disabled:opacity-30" aria-label="Move later"><ChevronRight className="size-3.5" /></button>
                  </span>
                  <button type="button" onClick={() => onMediaChange(media.filter((m) => m.id !== asset.id))} className="grid size-6 place-items-center rounded-md bg-black/65 text-white hover:bg-danger" aria-label="Remove"><X className="size-3.5" /></button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {(design || video) && (
        <div className="space-y-2">
          {design && <LinkedRow icon={<Palette />} kind="Design" name={design.name} thumb={design.render} href={`/studio/${design.id}`} status={design.render ? null : "Not exported yet"} onRemove={disabled ? undefined : () => onDesignChange(null)} />}
          {video && (
            <LinkedRow
              icon={<Clapperboard />}
              kind="Video"
              name={video.name}
              thumb={video.render ?? video.poster}
              href={`/videos/${video.id}`}
              status={video.renderStatus === "ready" && video.render ? null : video.renderStatus === "rendering" || video.renderStatus === "queued" ? "Rendering…" : "Not rendered yet"}
              onRemove={disabled ? undefined : () => onVideoChange(null)}
            />
          )}
        </div>
      )}

      {!disabled && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setPickerOpen(true)}><ImagePlus />Add images or video</Button>
          <LinkPicker kind="design" onPick={(d) => onDesignChange(d as LinkedDesign)} />
          <LinkPicker kind="video" onPick={(v) => onVideoChange(v as LinkedVideo)} />
        </div>
      )}

      <AssetPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        kinds={["image", "video"]}
        multiple
        title="Attach media"
        onSelect={(picked) => onMediaChange([...media, ...picked.filter((p) => !media.some((m) => m.id === p.id))].slice(0, 20))}
      />
    </div>
  );
}

function LinkedRow({ icon, kind, name, thumb, href, status, onRemove }: { icon: React.ReactNode; kind: string; name: string; thumb: AssetDTO | null; href: string; status: string | null; onRemove?: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-white/[0.02] p-2 pr-3">
      <div className="size-12 shrink-0 overflow-hidden rounded-lg border border-border">
        {thumb ? <AssetThumb asset={thumb} className="size-full" /> : <div className="grid size-full place-items-center bg-aurora-soft text-fg-muted [&_svg]:size-4">{icon}</div>}
      </div>
      <div className="min-w-0 flex-1">
        <p className="label-mono">{kind}</p>
        <Link href={href} className="block truncate text-[13px] font-medium hover:underline">{name}</Link>
      </div>
      {status ? <Badge tone="warning">{status}</Badge> : <Badge tone="success">Attached as media</Badge>}
      {onRemove && <Button variant="ghost" size="icon-sm" onClick={onRemove} aria-label={`Unlink ${kind.toLowerCase()}`}><X /></Button>}
    </div>
  );
}

function LinkPicker({ kind, onPick }: { kind: "design" | "video"; onPick: (item: LinkedDesign | LinkedVideo) => void }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<(LinkedDesign | LinkedVideo)[] | null>(null);
  const [pending, startTransition] = useTransition();

  const load = (next: boolean) => {
    setOpen(next);
    if (!next || items) return;
    startTransition(async () => {
      const res = await fetchLinkables({});
      if (!res.ok) return void toast.error(res.error);
      setItems(kind === "design" ? res.data.designs : res.data.videos);
    });
  };

  return (
    <Popover open={open} onOpenChange={load}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="ghost">{kind === "design" ? <Palette /> : <Clapperboard />}<Link2 className="-ml-1" />Link a {kind}</Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-2">
        {pending || !items ? (
          <div className="grid h-24 place-items-center"><Loader2 className="size-4 animate-spin text-fg-subtle" /></div>
        ) : items.length === 0 ? (
          <EmptyState className="py-6" title={`No ${kind}s yet`} description={kind === "design" ? "Create one in the Design Studio." : "Create one in the Video Editor."} />
        ) : (
          <div className="max-h-80 space-y-0.5 overflow-y-auto">
            {items.map((item) => {
              const thumb = item.render ?? ("poster" in item ? item.poster : null);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onPick(item);
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-surface-hover"
                >
                  <span className={cn("size-10 shrink-0 overflow-hidden rounded-md border border-border", !thumb && "bg-aurora-soft")}>{thumb && <AssetThumb asset={thumb} className="size-full" />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px]">{item.name}</span>
                    <span className="text-[11px] text-fg-subtle">{item.render ? "Ready to post" : kind === "design" ? "Needs export" : "Needs render"}</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
