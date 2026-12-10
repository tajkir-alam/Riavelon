"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, Check, CloudOff, Copy, Download, Film, Loader2, Magnet, Maximize2, Music2, Redo2, RotateCw, Scissors, Sparkles, Trash2, Type, Undo2, ZoomIn, ZoomOut } from "lucide-react";
import { toast } from "sonner";
import {
  clipFromAsset,
  duplicateClip,
  findClip,
  insertClip,
  newTextClip,
  projectDuration,
  removeClip,
  splitClip,
  type Clip,
} from "@riavelon/core/video";
import { AssetPicker } from "@/components/assets/asset-picker";
import { Button, Progress } from "@/components/ui";
import { Slider } from "@/components/ui/slider";
import { Tooltip } from "@/components/ui/tooltip";
import type { AssetDTO } from "@/features/assets/dto";
import { fetchVideoRenderState, renameVideo, requestVideoRender, saveVideoProject } from "@/features/videos/actions";
import type { VideoDTO } from "@/features/videos/dto";
import { cn } from "@/lib/utils";
import { RenderStatusBadge } from "../render-status";
import { Inspector } from "./inspector";
import { Preview } from "./preview";
import { createEditorStore, EditorContext, MAX_ZOOM, MIN_ZOOM, useEditor, useEditorStore, type EditorStore } from "./store";
import { Timeline } from "./timeline";

const AUTOSAVE_MS = 900;

export type EditorBrand = { palette: string[]; headingFont: string };

export function VideoEditor({ video, assets, brand }: { video: VideoDTO; assets: AssetDTO[]; brand: EditorBrand }) {
  const [store] = useState(() => createEditorStore({ videoId: video.id, name: video.name, project: video.project, render: video, savedAt: video.updatedAt, assets }));
  return (
    <EditorContext.Provider value={store}>
      <EditorShell brand={brand} />
    </EditorContext.Provider>
  );
}

function useAutosave(store: EditorStore) {
  const inflight = useRef<Promise<void> | null>(null);
  const savedRevision = useRef(0);

  const flush = useCallback(async () => {
    while (inflight.current) await inflight.current;
    const { revision, project, videoId, setSave } = store.getState();
    if (revision === savedRevision.current) return;
    setSave("saving");
    inflight.current = (async () => {
      const result = await saveVideoProject({ id: videoId, project });
      if (result.ok) {
        savedRevision.current = revision;
        store.setState({ savedAt: result.data.updatedAt, save: store.getState().revision === revision ? "saved" : "dirty" });
      } else {
        store.getState().setSave("error");
        toast.error(result.error);
      }
    })();
    await inflight.current;
    inflight.current = null;
  }, [store]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = store.subscribe((state, prev) => {
      if (state.revision === prev.revision) return;
      clearTimeout(timer);
      timer = setTimeout(() => void flush(), AUTOSAVE_MS);
    });
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (store.getState().save !== "saved") e.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      clearTimeout(timer);
      unsubscribe();
      window.removeEventListener("beforeunload", beforeUnload);
      void flush();
    };
  }, [store, flush]);

  return flush;
}

function EditorShell({ brand }: { brand: EditorBrand }) {
  const store = useEditorStore();
  const flush = useAutosave(store);
  const [picker, setPicker] = useState<"media" | "audio" | null>(null);

  const split = useCallback(() => {
    const s = store.getState();
    const selected = s.selectedId ? findClip(s.project, s.selectedId)?.clip : undefined;
    const target = selected ?? s.project.tracks.flatMap((t) => t.clips as Clip[]).find((c) => s.time > c.start && s.time < c.start + c.duration);
    if (!target) return void toast("Move the playhead over a clip to split it");
    const result = splitClip(s.project, target.id, s.time);
    if (!result.rightId) return void toast("Move the playhead inside the clip to split it");
    s.commit(result.project);
    s.select(result.rightId);
  }, [store]);

  const duplicate = useCallback(() => {
    const s = store.getState();
    if (!s.selectedId) return;
    const result = duplicateClip(s.project, s.selectedId);
    if (result.copyId) {
      s.commit(result.project);
      s.select(result.copyId);
    }
  }, [store]);

  const remove = useCallback(() => {
    const s = store.getState();
    if (!s.selectedId) return;
    s.commit(removeClip(s.project, s.selectedId));
    s.select(null);
  }, [store]);

  const addText = () => {
    const s = store.getState();
    const clip = newTextClip("Your headline", { fontFamily: brand.headingFont });
    s.commit(insertClip(s.project, clip, s.time));
    s.select(clip.id);
  };

  const addAssets = (assets: AssetDTO[]) => {
    const s = store.getState();
    s.addAssets(assets);
    let project = s.project;
    let at = s.time;
    let last: string | null = null;
    for (const asset of assets) {
      const clip = clipFromAsset(asset, projectDuration(project));
      project = insertClip(project, clip, asset.kind === "audio" ? 0 : at);
      const placed = findClip(project, clip.id)?.clip;
      if (placed && asset.kind !== "audio") at = placed.start + placed.duration;
      last = clip.id;
    }
    s.commit(project);
    s.select(last);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable=true], [role=dialog], [role=listbox], [role=menu]")) return;
      const s = store.getState();
      const mod = e.metaKey || e.ctrlKey;
      const fps = s.project.fps;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        s.redo();
      } else if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        duplicate();
      } else if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void flush();
      } else if (mod) {
        return;
      } else if (e.key === " ") {
        e.preventDefault();
        s.setPlaying(!s.playing);
      } else if (e.key.toLowerCase() === "s") {
        split();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        remove();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        s.setPlaying(false);
        const delta = (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 1 : 1 / fps);
        s.seek(Math.round((s.time + delta) * fps) / fps);
      } else if (e.key === "Home") {
        s.seek(0);
      } else if (e.key === "End") {
        s.seek(projectDuration(s.project));
      } else if (e.key === "Escape") {
        s.select(null);
      } else if (e.key === "=" || e.key === "+") {
        s.setZoom(s.zoom * 1.25);
      } else if (e.key === "-") {
        s.setZoom(s.zoom / 1.25);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [store, split, duplicate, remove, flush]);

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col lg:h-[calc(100dvh-4rem)]">
      <EditorHeader flush={flush} />
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="h-[52dvh] min-h-[320px] bg-[radial-gradient(ellipse_at_center,rgb(139_124_255/0.08),transparent_70%)] lg:h-auto lg:min-h-0 lg:flex-[1.3]">
            <Preview />
          </div>
          <div className="flex h-[300px] flex-col border-t border-border bg-[#080911]/80 backdrop-blur-xl lg:h-auto lg:min-h-[230px] lg:flex-1">
            <TimelineToolbar onAddMedia={() => setPicker("media")} onAddAudio={() => setPicker("audio")} onAddText={addText} onSplit={split} onDuplicate={duplicate} onDelete={remove} />
            <div className="min-h-0 flex-1">
              <Timeline />
            </div>
          </div>
        </div>
        <aside className="glass border-border lg:w-[328px] lg:shrink-0 lg:overflow-y-auto lg:rounded-none lg:border-y-0 lg:border-r-0 lg:border-l">
          <Inspector palette={brand.palette} onSplit={split} onDuplicate={duplicate} onDelete={remove} />
        </aside>
      </div>
      <AssetPicker open={picker === "media"} onOpenChange={(o) => !o && setPicker(null)} kinds={["video", "image"]} multiple title="Add to timeline" onSelect={addAssets} />
      <AssetPicker open={picker === "audio"} onOpenChange={(o) => !o && setPicker(null)} kinds={["audio"]} title="Add music or voice-over" onSelect={addAssets} />
    </div>
  );
}

function EditorHeader({ flush }: { flush: () => Promise<void> }) {
  const store = useEditorStore();
  const name = useEditor((s) => s.name);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const [draft, setDraft] = useState<string | null>(null);

  const rename = async () => {
    const next = draft?.trim();
    setDraft(null);
    if (!next || next === name) return;
    const result = await renameVideo({ id: store.getState().videoId, name: next });
    if (result.ok) store.getState().setName(result.data.name);
    else toast.error(result.error);
  };

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3 sm:px-4">
      <Tooltip content="All videos">
        <Button asChild variant="ghost" size="icon-sm">
          <Link href="/videos" aria-label="Back to videos">
            <ArrowLeft />
          </Link>
        </Button>
      </Tooltip>
      <input
        value={draft ?? name}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={rename}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setDraft(null);
        }}
        maxLength={120}
        aria-label="Video name"
        className="h-8 w-full max-w-[280px] min-w-0 truncate rounded-lg border border-transparent bg-transparent px-2 text-[15px] font-semibold outline-none hover:border-border focus:border-primary/50 focus:bg-white/[0.03]"
      />
      <SaveIndicator />
      <div className="ml-auto flex items-center gap-1">
        <Tooltip content="Undo (⌘Z)">
          <Button variant="ghost" size="icon-sm" disabled={!canUndo} onClick={() => store.getState().undo()} aria-label="Undo">
            <Undo2 />
          </Button>
        </Tooltip>
        <Tooltip content="Redo (⇧⌘Z)">
          <Button variant="ghost" size="icon-sm" disabled={!canRedo} onClick={() => store.getState().redo()} aria-label="Redo">
            <Redo2 />
          </Button>
        </Tooltip>
        <div className="mx-1.5 h-5 w-px bg-border" />
        <RenderPanel flush={flush} />
      </div>
    </header>
  );
}

function SaveIndicator() {
  const save = useEditor((s) => s.save);
  const content = {
    saved: { icon: <Check className="size-3.5 text-success" />, text: "Saved" },
    dirty: { icon: <span className="size-1.5 rounded-full bg-warning" />, text: "Unsaved" },
    saving: { icon: <Loader2 className="size-3.5 animate-spin" />, text: "Saving…" },
    error: { icon: <CloudOff className="size-3.5 text-danger" />, text: "Not saved" },
  }[save];
  return (
    <span className="hidden items-center gap-1.5 text-xs whitespace-nowrap text-fg-subtle sm:flex">
      {content.icon}
      {content.text}
    </span>
  );
}

function RenderPanel({ flush }: { flush: () => Promise<void> }) {
  const store = useEditorStore();
  const render = useEditor((s) => s.render);
  const name = useEditor((s) => s.name);
  const revision = useEditor((s) => s.revision);
  const renderRevision = useEditor((s) => s.renderRevision);
  const savedAt = useEditor((s) => s.savedAt);
  const [starting, setStarting] = useState(false);
  const active = render.renderStatus === "queued" || render.renderStatus === "rendering";

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const poll = async () => {
      const result = await fetchVideoRenderState({ id: store.getState().videoId });
      if (cancelled || !result.ok) return;
      const previous = store.getState().render.renderStatus;
      store.getState().setRender(result.data);
      if (previous !== "ready" && result.data.renderStatus === "ready") toast.success("Your MP4 is ready", { description: "Download it or attach it to a post." });
      if (previous !== "failed" && result.data.renderStatus === "failed") toast.error("Render failed", { description: result.data.renderError ?? undefined });
    };
    const timer = setInterval(() => void poll(), 1500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [active, store]);

  const start = async () => {
    setStarting(true);
    try {
      await flush();
      if (store.getState().save === "error") return;
      const result = await requestVideoRender({ id: store.getState().videoId });
      if (!result.ok) return void toast.error(result.error);
      store.setState({ render: result.data, renderRevision: store.getState().revision });
    } finally {
      setStarting(false);
    }
  };

  const outdated =
    render.renderStatus === "ready" &&
    (renderRevision !== null ? revision !== renderRevision : render.renderedAt !== null && savedAt > render.renderedAt);

  if (active) {
    return (
      <div className="flex w-44 flex-col gap-1.5 sm:w-56">
        <div className="flex items-center justify-between text-[11px]">
          <span className="flex items-center gap-1.5 text-fg-muted">
            <Loader2 className="size-3 animate-spin text-accent" />
            {render.renderStatus === "queued" ? "Waiting for the renderer…" : "Rendering MP4"}
          </span>
          <span className="font-mono text-fg">{render.renderProgress}%</span>
        </div>
        <Progress value={render.renderStatus === "queued" ? 2 : render.renderProgress} />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      {render.renderStatus === "failed" && (
        <Tooltip content={render.renderError ?? "The last render failed"}>
          <span className="hidden items-center gap-1 text-xs text-danger sm:flex">
            <AlertTriangle className="size-3.5" /> Failed
          </span>
        </Tooltip>
      )}
      {render.renderStatus === "ready" && render.renderUrl && (
        <>
          {outdated ? (
            <span className="hidden text-xs text-warning md:inline">Edited since last render</span>
          ) : (
            <span className="hidden md:inline">
              <RenderStatusBadge state={render} />
            </span>
          )}
          <Button asChild size="sm">
            <a href={`${render.renderUrl}?download=1`} download={`${name}.mp4`}>
              <Download /> Download
            </a>
          </Button>
        </>
      )}
      <Button variant="primary" size="sm" loading={starting} onClick={start}>
        {render.renderStatus === "ready" || render.renderStatus === "failed" ? <RotateCw /> : <Sparkles />}
        {render.renderStatus === "ready" ? "Render again" : render.renderStatus === "failed" ? "Retry render" : "Render MP4"}
      </Button>
    </div>
  );
}

function TimelineToolbar(props: { onAddMedia: () => void; onAddAudio: () => void; onAddText: () => void; onSplit: () => void; onDuplicate: () => void; onDelete: () => void }) {
  const store = useEditorStore();
  const zoom = useEditor((s) => s.zoom);
  const snapping = useEditor((s) => s.snapping);
  const hasSelection = useEditor((s) => s.selectedId !== null);

  const fit = () => {
    const s = store.getState();
    const width = (document.querySelector("[data-timeline-viewport]")?.clientWidth ?? 900) - 200;
    s.setZoom(width / Math.max(4, projectDuration(s.project) + 1));
  };

  return (
    <div className="flex h-11 shrink-0 items-center gap-1 overflow-x-auto border-b border-border px-2 sm:px-3" data-timeline-viewport>
      <ToolButton label="Add video or image" onClick={props.onAddMedia} icon={<Film />} text="Media" />
      <ToolButton label="Add text" onClick={props.onAddText} icon={<Type />} text="Text" />
      <ToolButton label="Add music or voice-over" onClick={props.onAddAudio} icon={<Music2 />} text="Audio" />
      <div className="mx-1 h-5 w-px shrink-0 bg-border" />
      <ToolButton label="Split at playhead (S)" onClick={props.onSplit} icon={<Scissors />} />
      <ToolButton label="Duplicate (⌘D)" onClick={props.onDuplicate} icon={<Copy />} disabled={!hasSelection} />
      <ToolButton label="Delete (Del)" onClick={props.onDelete} icon={<Trash2 />} disabled={!hasSelection} />
      <div className="mx-1 h-5 w-px shrink-0 bg-border" />
      <Tooltip content={snapping ? "Snapping on" : "Snapping off"}>
        <button
          type="button"
          onClick={() => store.getState().toggleSnapping()}
          className={cn("grid size-7 shrink-0 place-items-center rounded-lg transition-colors", snapping ? "bg-warning/15 text-warning" : "text-fg-subtle hover:bg-surface-hover hover:text-fg")}
          aria-pressed={snapping}
          aria-label="Toggle snapping"
        >
          <Magnet className="size-3.5" />
        </button>
      </Tooltip>
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        <ToolButton label="Zoom out (−)" onClick={() => store.getState().setZoom(zoom / 1.25)} icon={<ZoomOut />} />
        <Slider className="w-24 sm:w-32" value={[Math.log(zoom)]} min={Math.log(MIN_ZOOM)} max={Math.log(MAX_ZOOM)} step={0.01} onValueChange={([v]) => store.getState().setZoom(Math.exp(v))} aria-label="Timeline zoom" />
        <ToolButton label="Zoom in (+)" onClick={() => store.getState().setZoom(zoom * 1.25)} icon={<ZoomIn />} />
        <ToolButton label="Fit to view" onClick={fit} icon={<Maximize2 />} />
      </div>
    </div>
  );
}

function ToolButton({ label, onClick, icon, text, disabled }: { label: string; onClick: () => void; icon: React.ReactNode; text?: string; disabled?: boolean }) {
  return (
    <Tooltip content={label}>
      <Button variant="ghost" size={text ? "xs" : "icon-sm"} onClick={onClick} disabled={disabled} aria-label={label} className="shrink-0">
        {icon}
        {text}
      </Button>
    </Tooltip>
  );
}
