"use client";

 
import { useEffect, useMemo, useRef, useState } from "react";
import { Eye, EyeOff, Film, Image as ImageIcon, MoreVertical, Music2, Palette, Plus, Trash2, Type, Volume2, VolumeX } from "lucide-react";
import {
  addTrack,
  moveClip,
  projectDuration,
  removeTrack,
  snap,
  snapPoints,
  trimClip,
  updateTrack,
  type Clip,
  type Track,
  type TrackKind,
} from "@riavelon/core/video";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { assetUrl } from "./preview";
import { useEditor, useEditorStore } from "./store";

const HEADER_WIDTH = 176;
const RULER_HEIGHT = 30;
const LANE_HEIGHT: Record<TrackKind, number> = { visual: 58, text: 40, audio: 46 };
const TICK_STEPS = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60];

type DragMode = "move" | "trim-start" | "trim-end";

export function displayOrder(tracks: Track[]): Track[] {
  return [...tracks.filter((t) => t.kind !== "audio").reverse(), ...tracks.filter((t) => t.kind === "audio")];
}

export function Timeline() {
  const store = useEditorStore();
  const scrollRef = useRef<HTMLDivElement>(null);
  const tracks = useEditor((s) => s.project.tracks);
  const zoom = useEditor((s) => s.zoom);
  const duration = useEditor((s) => projectDuration(s.project));
  const [viewport, setViewport] = useState(800);
  const [guide, setGuide] = useState<number | null>(null);
  const ordered = useMemo(() => displayOrder(tracks), [tracks]);

  useEffect(() => {
    const el = scrollRef.current!;
    const observer = new ResizeObserver(([entry]) => setViewport(entry.contentRect.width - HEADER_WIDTH));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = scrollRef.current!;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const state = store.getState();
      state.setZoom(state.zoom * (e.deltaY > 0 ? 0.9 : 1.1));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [store]);

  const contentWidth = Math.max(viewport, (duration + 8) * zoom);

  const timeAt = (clientX: number) => {
    const el = scrollRef.current!;
    const left = el.getBoundingClientRect().left + HEADER_WIDTH;
    return Math.max(0, (clientX - left + el.scrollLeft) / store.getState().zoom);
  };

  const scrub = (event: React.PointerEvent) => {
    if (event.button !== 0) return;
    const state = store.getState();
    state.setPlaying(false);
    state.seek(timeAt(event.clientX));
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture(event.pointerId);
    const onMove = (e: PointerEvent) => store.getState().seek(timeAt(e.clientX));
    const onUp = () => {
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerup", onUp);
    };
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", onUp);
  };

  const startDrag = (event: React.PointerEvent, clip: Clip, mode: DragMode) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    const state = store.getState();
    state.select(clip.id);
    state.setPlaying(false);
    const base = state.project;
    const startX = event.clientX;
    const points = state.snapping ? snapPoints(base, clip.id, state.time) : [];
    const threshold = 8 / state.zoom;
    const asset = "assetId" in clip ? state.assets[clip.assetId] : undefined;
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture(event.pointerId);
    let latest = base;
    let moved = false;

    const onMove = (e: PointerEvent) => {
      const dx = (e.clientX - startX) / state.zoom;
      if (!moved && Math.abs(e.clientX - startX) < 3) return;
      moved = true;
      let snapped: number | null = null;
      if (mode === "move") {
        let start = clip.start + dx;
        const a = snap(start, points, threshold);
        const b = snap(start + clip.duration, points, threshold);
        if (a.snapped !== null && (b.snapped === null || Math.abs(a.value - start) <= Math.abs(b.value - start - clip.duration))) {
          start = a.value;
          snapped = a.snapped;
        } else if (b.snapped !== null) {
          start = b.value - clip.duration;
          snapped = b.snapped;
        }
        const lane = document.elementsFromPoint(e.clientX, e.clientY).find((el) => el instanceof HTMLElement && el.dataset.trackId) as HTMLElement | undefined;
        latest = moveClip(base, clip.id, start, lane?.dataset.trackId);
      } else {
        const edge = mode === "trim-start" ? clip.start : clip.start + clip.duration;
        const result = snap(edge + dx, points, threshold);
        snapped = result.snapped;
        latest = trimClip(base, clip.id, mode === "trim-start" ? "start" : "end", result.value, asset?.kind === "image" ? null : asset?.duration);
      }
      setGuide(snapped);
      store.getState().preview(latest);
    };
    const onUp = () => {
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerup", onUp);
      setGuide(null);
      if (moved && latest !== base) return store.getState().commit(latest, base);
      const { time, seek } = store.getState();
      if (!moved && (time < clip.start || time >= clip.start + clip.duration)) seek(clip.start + Math.min(0.6, clip.duration / 2));
    };
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", onUp);
  };

  return (
    <div ref={scrollRef} className="relative h-full overflow-auto overscroll-contain select-none" style={{ scrollbarGutter: "stable" }}>
      <div className="relative" style={{ width: HEADER_WIDTH + contentWidth }}>
        <div className="sticky top-0 z-20 flex" style={{ height: RULER_HEIGHT }}>
          <div className="sticky left-0 z-30 flex shrink-0 items-center border-r border-b border-border bg-[#0a0b14] px-3" style={{ width: HEADER_WIDTH }}>
            <AddTrackMenu />
          </div>
          <Ruler width={contentWidth} onPointerDown={scrub} />
        </div>

        {ordered.map((track) => (
          <div key={track.id} className="flex" style={{ height: LANE_HEIGHT[track.kind] }}>
            <TrackHeader track={track} />
            <div
              data-track-id={track.id}
              onPointerDown={(e) => {
                store.getState().select(null);
                scrub(e);
              }}
              className={cn("relative border-b border-border/60", track.kind === "visual" ? "bg-white/[0.015]" : track.kind === "text" ? "bg-pink/[0.02]" : "bg-accent/[0.02]")}
              style={{ width: contentWidth }}
            >
              {(track.clips as Clip[]).map((clip) => (
                <ClipBlock key={clip.id} clip={clip} track={track} onDrag={startDrag} />
              ))}
            </div>
          </div>
        ))}

        {guide !== null && <div className="pointer-events-none absolute top-0 bottom-0 z-10 w-px bg-warning/80" style={{ left: HEADER_WIDTH + guide * zoom }} />}
        <Playhead />
      </div>
    </div>
  );
}

function Ruler({ width, onPointerDown }: { width: number; onPointerDown: (e: React.PointerEvent) => void }) {
  const zoom = useEditor((s) => s.zoom);
  const step = TICK_STEPS.find((s) => s * zoom >= 64) ?? 60;
  const labels = Math.ceil(width / zoom / step) + 1;
  const minor = step / 4;

  return (
    <div
      onPointerDown={onPointerDown}
      className="relative cursor-ew-resize border-b border-border bg-[#0a0b14]/95 backdrop-blur"
      style={{
        width,
        backgroundImage: `repeating-linear-gradient(to right, rgb(255 255 255 / 0.13) 0 1px, transparent 1px ${minor * zoom}px)`,
        backgroundSize: `100% 6px`,
        backgroundPosition: "0 100%",
        backgroundRepeat: "repeat-x",
      }}
    >
      {Array.from({ length: labels }, (_, i) => i * step).map((t) => (
        <div key={t} className="absolute top-0 bottom-0 border-l border-white/20 pl-1.5" style={{ left: t * zoom }}>
          <span className="font-mono text-[10px] leading-6 text-fg-subtle">{formatRuler(t, step)}</span>
        </div>
      ))}
    </div>
  );
}

function formatRuler(t: number, step: number) {
  const m = Math.floor(t / 60);
  const s = t % 60;
  const body = step < 1 ? s.toFixed(step < 0.5 ? 2 : 1) : String(Math.round(s));
  return m ? `${m}:${body.padStart(step < 1 ? 4 : 2, "0")}` : `${body}s`;
}

function Playhead() {
  const time = useEditor((s) => s.time);
  const zoom = useEditor((s) => s.zoom);
  return (
    <div className="pointer-events-none absolute top-0 bottom-0 z-20 w-px bg-white shadow-[0_0_12px_rgb(255_255_255/0.6)]" style={{ left: HEADER_WIDTH + time * zoom }}>
      <div className="absolute -top-px -left-[6px] h-3 w-[13px] rounded-b-[4px] bg-white [clip-path:polygon(0_0,100%_0,100%_60%,50%_100%,0_60%)]" />
    </div>
  );
}

const KIND_ICON = { visual: Film, text: Type, audio: Music2 } as const;

function TrackHeader({ track }: { track: Track }) {
  const store = useEditorStore();
  const Icon = KIND_ICON[track.kind];
  const muted = track.kind !== "text" && track.muted;
  const hidden = track.kind !== "audio" && track.hidden;
  const [editing, setEditing] = useState(false);
  const change = (patch: { muted?: boolean; hidden?: boolean; name?: string }) => store.getState().commit(updateTrack(store.getState().project, track.id, patch));
  const rename = (value: string) => {
    setEditing(false);
    const name = value.trim().slice(0, 60);
    if (name && name !== track.name) change({ name });
  };

  return (
    <div className="group sticky left-0 z-10 flex shrink-0 items-center gap-2 border-r border-b border-border/60 bg-[#0a0b14] pr-1.5 pl-3" style={{ width: HEADER_WIDTH }}>
      <Icon className={cn("size-3.5 shrink-0", track.kind === "visual" ? "text-primary" : track.kind === "text" ? "text-pink" : "text-accent")} />
      {editing ? (
        <input
          autoFocus
          defaultValue={track.name}
          onBlur={(e) => rename(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") rename(e.currentTarget.value);
            if (e.key === "Escape") setEditing(false);
            e.stopPropagation();
          }}
          className="h-6 min-w-0 flex-1 rounded-md border border-primary/50 bg-white/5 px-1.5 text-xs text-fg outline-none"
        />
      ) : (
        <span onDoubleClick={() => setEditing(true)} className={cn("min-w-0 flex-1 truncate text-xs", hidden || muted ? "text-fg-subtle line-through" : "text-fg-muted")}>
          {track.name}
        </span>
      )}
      {track.kind !== "audio" && (
        <button type="button" onClick={() => change({ hidden: !hidden })} className="rounded p-1 text-fg-subtle hover:bg-surface-hover hover:text-fg" aria-label={hidden ? "Show track" : "Hide track"}>
          {hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
        </button>
      )}
      {track.kind !== "text" && (
        <button type="button" onClick={() => change({ muted: !muted })} className="rounded p-1 text-fg-subtle hover:bg-surface-hover hover:text-fg" aria-label={muted ? "Unmute track" : "Mute track"}>
          {muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
        </button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className="rounded p-1 text-fg-subtle opacity-0 group-hover:opacity-100 hover:bg-surface-hover hover:text-fg data-[state=open]:opacity-100" aria-label="Track options">
            <MoreVertical className="size-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => setEditing(true)}>Rename</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem destructive onSelect={() => store.getState().commit(removeTrack(store.getState().project, track.id))}>
            <Trash2 /> Delete track{track.clips.length ? ` and ${track.clips.length} clip${track.clips.length === 1 ? "" : "s"}` : ""}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function AddTrackMenu() {
  const store = useEditorStore();
  const add = (kind: TrackKind) => store.getState().commit(addTrack(store.getState().project, kind).project);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[11px] font-medium text-fg-muted hover:bg-surface-hover hover:text-fg">
          <Plus className="size-3.5" /> Track
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem onSelect={() => add("visual")}>
          <Film /> Video / overlay track
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => add("text")}>
          <Type /> Text track
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => add("audio")}>
          <Music2 /> Audio track
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ClipBlock({ clip, track, onDrag }: { clip: Clip; track: Track; onDrag: (e: React.PointerEvent, clip: Clip, mode: DragMode) => void }) {
  const zoom = useEditor((s) => s.zoom);
  const selected = useEditor((s) => s.selectedId === clip.id);
  const asset = useEditor((s) => ("assetId" in clip ? s.assets[clip.assetId] : undefined));
  const width = Math.max(clip.duration * zoom, 6);
  const dim = (track.kind !== "audio" && track.hidden) || (track.kind !== "text" && track.muted && clip.type === "audio");

  const tone =
    clip.type === "text"
      ? "border-pink/40 bg-gradient-to-b from-pink/30 to-pink/15"
      : clip.type === "audio"
        ? "border-accent/40 bg-accent/15"
        : clip.type === "color"
          ? "border-white/15"
          : "border-primary/40 bg-primary/20";

  return (
    <div
      onPointerDown={(e) => onDrag(e, clip, "move")}
      className={cn(
        "group/clip absolute top-1 bottom-1 cursor-grab overflow-hidden rounded-lg border active:cursor-grabbing",
        tone,
        selected ? "z-10 ring-2 ring-white shadow-[0_0_24px_-4px_rgb(139_124_255/0.8)]" : "hover:brightness-125",
        dim && "opacity-40",
      )}
      style={{
        left: clip.start * zoom,
        width,
        ...(clip.type === "color" ? { background: clip.color2 ? `linear-gradient(180deg, ${clip.color}, ${clip.color2})` : clip.color } : {}),
      }}
      title={label(clip, asset?.name)}
    >
      {(clip.type === "image" || clip.type === "video") && asset && (
        <div className="pointer-events-none absolute inset-0 flex opacity-70">
          {clip.type === "image" ? (
            <div className="size-full" style={{ backgroundImage: `url(${assetUrl(asset.id)})`, backgroundSize: "auto 100%", backgroundRepeat: "repeat-x" }} />
          ) : (
            <video src={`${assetUrl(asset.id)}#t=${clip.trimStart + 0.1}`} preload="metadata" muted className="h-full w-auto max-w-none object-cover" />
          )}
        </div>
      )}
      {clip.type === "audio" && <Waveform seed={clip.id} />}
      <div className="pointer-events-none relative flex h-full items-center gap-1.5 px-2.5">
        <ClipIcon clip={clip} />
        <span className={cn("truncate text-[11px] font-medium drop-shadow", clip.type === "color" ? "text-white mix-blend-difference" : "text-white")}>{label(clip, asset?.name)}</span>
      </div>
      <span
        onPointerDown={(e) => onDrag(e, clip, "trim-start")}
        className="absolute top-0 bottom-0 left-0 w-2 cursor-ew-resize bg-white/0 transition-colors group-hover/clip:bg-white/25 hover:!bg-white/60"
      />
      <span
        onPointerDown={(e) => onDrag(e, clip, "trim-end")}
        className="absolute top-0 right-0 bottom-0 w-2 cursor-ew-resize bg-white/0 transition-colors group-hover/clip:bg-white/25 hover:!bg-white/60"
      />
    </div>
  );
}

function ClipIcon({ clip }: { clip: Clip }) {
  const className = "size-3 shrink-0 text-white/80";
  if (clip.type === "video") return <Film className={className} />;
  if (clip.type === "image") return <ImageIcon className={className} />;
  if (clip.type === "color") return <Palette className={className} />;
  if (clip.type === "text") return <Type className={className} />;
  return <Music2 className={className} />;
}

function label(clip: Clip, assetName?: string) {
  if (clip.type === "text") return clip.text || "Text";
  if (clip.type === "color") return clip.color2 ? "Gradient" : "Colour";
  return assetName ?? (clip.type === "audio" ? "Audio" : "Media");
}

function waveformBars(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 33 + seed.charCodeAt(i)) >>> 0;
  const bars: number[] = [];
  for (let i = 0; i < 160; i++) {
    h = (h * 1664525 + 1013904223) >>> 0;
    bars.push(0.25 + 0.75 * Math.abs(Math.sin(i * 0.35 + (h % 100) / 30)) * ((h % 1000) / 1000 * 0.6 + 0.4));
  }
  return bars;
}

function Waveform({ seed }: { seed: string }) {
  const bars = useMemo(() => waveformBars(seed), [seed]);
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center gap-[2px] px-1 opacity-60">
      {bars.map((v, i) => (
        <span key={i} className="w-[2px] shrink-0 rounded-full bg-accent" style={{ height: `${v * 80}%` }} />
      ))}
    </div>
  );
}
