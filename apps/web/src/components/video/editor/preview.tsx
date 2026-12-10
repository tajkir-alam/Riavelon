"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, SkipBack, SkipForward, StepBack, StepForward } from "lucide-react";
import {
  createCompositor,
  findClip,
  fontString,
  projectDuration,
  updateClip,
  wrapText,
  type Compositor,
  type MediaClip,
  type TextClip,
  type VideoProject,
} from "@riavelon/core/video";
import { Button } from "@/components/ui";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useEditor, useEditorStore } from "./store";

export const assetUrl = (id: string) => `/api/assets/${id}`;

export function formatTimecode(seconds: number, fps = 30) {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  const frame = Math.floor((s - Math.floor(s)) * fps);
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}:${String(frame).padStart(2, "0")}`;
}

export function Preview() {
  const store = useEditorStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const compositorRef = useRef<Compositor | null>(null);
  const requestRef = useRef<(t: number) => void>(() => {});
  const [display, setDisplay] = useState({ width: 0, height: 0 });
  const width = useEditor((s) => s.project.width);
  const height = useEditor((s) => s.project.height);
  const playing = useEditor((s) => s.playing);

  useEffect(() => {
    const canvas = canvasRef.current!;
    let pending: number | null = null;
    let busy = false;
    let disposed = false;
    const request = (t: number) => {
      pending = t;
      if (busy) return;
      busy = true;
      void (async () => {
        while (pending !== null && !disposed) {
          const next = pending;
          pending = null;
          await compositor.renderFrame(next);
        }
        busy = false;
      })();
    };
    const compositor = createCompositor(canvas, store.getState().project, {
      assetUrl,
      mode: "preview",
      onMediaReady: () => {
        if (!store.getState().playing) request(store.getState().time);
      },
    });
    compositorRef.current = compositor;
    requestRef.current = request;
    request(store.getState().time);

    const unsubscribe = store.subscribe((state, prev) => {
      if (state.project !== prev.project) compositor.setProject(state.project);
      if (!state.playing && (state.project !== prev.project || state.time !== prev.time)) request(state.time);
    });
    return () => {
      disposed = true;
      unsubscribe();
      compositor.destroy();
      compositorRef.current = null;
    };
  }, [store]);

  useEffect(() => {
    const container = containerRef.current!;
    const observer = new ResizeObserver(([entry]) => {
      const { width: cw, height: ch } = entry.contentRect;
      const scale = Math.min(cw / width, ch / height);
      setDisplay({ width: Math.floor(width * scale), height: Math.floor(height * scale) });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [width, height]);

  useEffect(() => {
    const compositor = compositorRef.current;
    if (!compositor || !playing) return;
    const state = store.getState();
    const duration = projectDuration(state.project);
    const from = state.time >= duration - 0.05 ? 0 : state.time;
    const started = performance.now();
    let frame = 0;
    compositor.play(from);
    const loop = () => {
      const t = from + (performance.now() - started) / 1000;
      const end = projectDuration(store.getState().project);
      if (t >= end) {
        store.setState({ playing: false, time: end });
        return;
      }
      compositor.tick(t);
      store.setState({ time: t });
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      compositor.pause();
      requestRef.current(store.getState().time);
    };
  }, [playing, store]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={containerRef} className="relative grid min-h-0 flex-1 place-items-center p-2">
        <div className="relative overflow-hidden rounded-xl shadow-[0_30px_80px_-30px_rgb(0_0_0/0.9)] ring-1 ring-white/10" style={{ width: display.width, height: display.height }}>
          <canvas ref={canvasRef} className="block size-full bg-black" />
          <SelectionOverlay display={display} />
        </div>
      </div>
      <Transport />
    </div>
  );
}

function Transport() {
  const store = useEditorStore();
  const playing = useEditor((s) => s.playing);
  const time = useEditor((s) => s.time);
  const fps = useEditor((s) => s.project.fps);
  const duration = useEditor((s) => projectDuration(s.project));
  const step = (frames: number) => {
    store.getState().setPlaying(false);
    store.getState().seek(Math.round((store.getState().time + frames / fps) * fps) / fps);
  };

  return (
    <div className="flex items-center justify-center gap-1 px-3 pb-3">
      <span className="mr-auto w-24 font-mono text-xs text-fg tabular-nums">{formatTimecode(time, fps)}</span>
      <Tooltip content="Start (Home)">
        <Button variant="ghost" size="icon-sm" onClick={() => (store.getState().setPlaying(false), store.getState().seek(0))} aria-label="Go to start">
          <SkipBack />
        </Button>
      </Tooltip>
      <Tooltip content="Previous frame (←)">
        <Button variant="ghost" size="icon-sm" onClick={() => step(-1)} aria-label="Previous frame">
          <StepBack />
        </Button>
      </Tooltip>
      <button
        type="button"
        onClick={() => store.getState().setPlaying(!playing)}
        className="mx-1 grid size-10 place-items-center rounded-full bg-aurora text-white shadow-[0_8px_30px_-8px_rgb(139_124_255/0.7)] transition-transform hover:scale-105 active:scale-95"
        aria-label={playing ? "Pause" : "Play"}
      >
        {playing ? <Pause className="size-4 fill-current" /> : <Play className="ml-0.5 size-4 fill-current" />}
      </button>
      <Tooltip content="Next frame (→)">
        <Button variant="ghost" size="icon-sm" onClick={() => step(1)} aria-label="Next frame">
          <StepForward />
        </Button>
      </Tooltip>
      <Tooltip content="End (End)">
        <Button variant="ghost" size="icon-sm" onClick={() => (store.getState().setPlaying(false), store.getState().seek(duration))} aria-label="Go to end">
          <SkipForward />
        </Button>
      </Tooltip>
      <span className="ml-auto w-24 text-right font-mono text-xs text-fg-subtle tabular-nums">{formatTimecode(duration, fps)}</span>
    </div>
  );
}

let measureContext: CanvasRenderingContext2D | null = null;
function measure() {
  measureContext ??= document.createElement("canvas").getContext("2d");
  return measureContext!;
}

function textBox(clip: TextClip, project: VideoProject) {
  const { style } = clip;
  const px = style.fontSize * Math.min(project.width, project.height);
  const ctx = measure();
  ctx.font = fontString(style, px);
  ctx.letterSpacing = `${(style.letterSpacing ?? 0) * px}px`;
  const pad = style.background ? px * 0.32 : 0;
  const lines = wrapText(ctx, style.uppercase ? clip.text.toUpperCase() : clip.text, Math.max(px, style.width * project.width - pad * 2));
  const blockHeight = lines.length * px * (style.lineHeight ?? 1.15) + pad;
  return { x: style.x, y: style.y - blockHeight / project.height / 2, width: style.width, height: blockHeight / project.height };
}

function SelectionOverlay({ display }: { display: { width: number; height: number } }) {
  const store = useEditorStore();
  const selected = useEditor((s) => {
    if (!s.selectedId || s.playing) return null;
    const found = findClip(s.project, s.selectedId);
    if (!found || s.time < found.clip.start || s.time >= found.clip.start + found.clip.duration) return null;
    if (found.clip.type === "text") return found.clip;
    if ((found.clip.type === "image" || found.clip.type === "video") && found.clip.box) return found.clip;
    return null;
  });
  const project = useEditor((s) => s.project);
  if (!selected || !display.width) return null;

  const rect = selected.type === "text" ? textBox(selected, project) : (selected as MediaClip).box!;

  const drag = (event: React.PointerEvent, mode: "move" | "resize") => {
    event.preventDefault();
    event.stopPropagation();
    const base = store.getState().project;
    const startX = event.clientX;
    const startY = event.clientY;
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture(event.pointerId);
    let latest = base;
    const onMove = (e: PointerEvent) => {
      const dx = (e.clientX - startX) / display.width;
      const dy = (e.clientY - startY) / display.height;
      if (selected.type === "text") {
        latest = updateClip<TextClip>(base, selected.id, { style: { ...selected.style, x: round(selected.style.x + dx), y: round(selected.style.y + dy) } });
      } else {
        const box = selected.box!;
        const width = Math.max(0.05, box.width + dx);
        const next = mode === "move" ? { ...box, x: round(box.x + dx), y: round(box.y + dy) } : { ...box, width: round(width), height: round(width * (box.height / box.width)) };
        latest = updateClip<MediaClip>(base, selected.id, { box: next });
      }
      store.getState().preview(latest);
    };
    const onUp = () => {
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerup", onUp);
      if (latest !== base) store.getState().commit(latest, base);
    };
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", onUp);
  };

  return (
    <div
      onPointerDown={(e) => drag(e, "move")}
      className={cn("absolute cursor-move rounded-[4px] border border-dashed border-white/80 bg-white/3 shadow-[0_0_0_1px_rgb(139_124_255/0.6)]")}
      style={{ left: rect.x * display.width, top: rect.y * display.height, width: rect.width * display.width, height: rect.height * display.height }}
    >
      <span className="absolute -top-5 left-0 rounded bg-primary px-1.5 py-px text-[10px] font-medium text-white">{selected.type === "text" ? "Drag to move" : "Overlay"}</span>
      {selected.type !== "text" && <span onPointerDown={(e) => drag(e, "resize")} className="absolute -right-1.5 -bottom-1.5 size-3 cursor-nwse-resize rounded-sm border border-white bg-primary" />}
    </div>
  );
}

const round = (n: number) => Math.round(n * 1000) / 1000;
