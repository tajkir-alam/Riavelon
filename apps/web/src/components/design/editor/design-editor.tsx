"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useShallow } from "zustand/react/shallow";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronDown,
  CloudUpload,
  Download,
  FileImage,
  ImageDown,
  KanbanSquare,
  Loader2,
  Maximize,
  Minus,
  MonitorSmartphone,
  Plus,
  Redo2,
  Sparkles,
  Undo2,
} from "lucide-react";
import { getPreset } from "@riavelon/core/design";
import type { BrandKit } from "@riavelon/core/domain";
import { Badge, Button } from "@/components/ui";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip } from "@/components/ui/tooltip";
import { getDesignRenderState, renameDesign, requestDesignRender, saveDesign } from "@/features/designs/actions";
import type { DesignDTO } from "@/features/designs/dto";
import { cn } from "@/lib/utils";
import { renderDesignToBlob } from "../engine/render";
import { CanvasStage } from "./canvas-stage";
import { LeftPanel } from "./left-panel";
import { PropertiesPanel } from "./properties-panel";
import { useEditor, type ElementPatch } from "./store";

const AUTOSAVE_MS = 900;
const RENDER_TIMEOUT_MS = 120_000;

type RenderState = { status: "idle" | "rendering" | "failed" } | { status: "ready"; assetId: string };

function slugify(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "design";
}

function download(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function DesignEditor({ design, kit }: { design: DesignDTO; kit: BrandKit }) {
  const [name, setName] = useState(design.name);
  const [preset, setPreset] = useState(design.preset);
  const [render, setRender] = useState<RenderState>(design.renderUrl && design.renderAssetId ? { status: "ready", assetId: design.renderAssetId } : { status: "idle" });
  useState(() => useEditor.getState().init(design.document));
  const presetRef = useRef(design.preset);
  const lastSaved = useRef(design.document);
  const saving = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const saveNow = useCallback(async function save(): Promise<boolean> {
    if (timer.current) clearTimeout(timer.current);
    if (saving.current) await saving.current;
    const target = useEditor.getState().doc;
    if (target === lastSaved.current) {
      if (useEditor.getState().save !== "error") useEditor.getState().setSave("saved");
      return true;
    }
    useEditor.getState().setSave("saving");
    let ok = false;
    const run = saveDesign({ id: design.id, document: target, preset: presetRef.current }).then((result) => {
      ok = result.ok;
      if (result.ok) {
        lastSaved.current = target;
        useEditor.getState().setSave(useEditor.getState().doc === target ? "saved" : "dirty");
      } else {
        useEditor.getState().setSave("error");
        toast.error("Couldn’t save the design", { description: result.error });
      }
    });
    saving.current = run;
    await run.catch(() => useEditor.getState().setSave("error"));
    saving.current = null;
    if (ok && useEditor.getState().doc !== lastSaved.current) timer.current = setTimeout(() => void save(), AUTOSAVE_MS);
    return ok;
  }, [design.id]);

  useEffect(() => {
    const unsubscribe = useEditor.subscribe((state, prev) => {
      if (state.doc === prev.doc) return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void saveNow(), AUTOSAVE_MS);
      setRender((r) => (r.status === "ready" ? { status: "idle" } : r));
    });
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (useEditor.getState().save !== "saved") event.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      unsubscribe();
      window.removeEventListener("beforeunload", beforeUnload);
      if (timer.current) clearTimeout(timer.current);
      if (useEditor.getState().doc !== lastSaved.current) void saveNow();
    };
  }, [saveNow]);

  useKeyboardShortcuts(saveNow);

  const onPresetChange = (next: string) => {
    presetRef.current = next;
    setPreset(next);
  };

  const rename = async (next: string) => {
    const trimmed = next.trim();
    if (!trimmed || trimmed === design.name) return setName(trimmed || design.name);
    const result = await renameDesign({ id: design.id, name: trimmed });
    if (!result.ok) {
      toast.error(result.error);
      setName(design.name);
    }
  };

  const downloadLocal = async (format: "png" | "jpeg") => {
    const id = toast.loading("Preparing your download…");
    try {
      const blob = await renderDesignToBlob(useEditor.getState().doc, kit, format);
      const url = URL.createObjectURL(blob);
      download(url, `${slugify(name)}.${format === "jpeg" ? "jpg" : "png"}`);
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast.success("Downloaded", { id });
    } catch {
      toast.error("Couldn’t export the image", { id, description: "An image in the design may have failed to load." });
    }
  };

  const saveToAssets = async () => {
    if (!(await saveNow())) return;
    setRender({ status: "rendering" });
    const requested = await requestDesignRender({ id: design.id });
    if (!requested.ok) {
      setRender({ status: "failed" });
      return toast.error(requested.error);
    }
    const startedAt = Date.parse(requested.data.requestedAt);
    const deadline = Date.now() + RENDER_TIMEOUT_MS;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      const state = await getDesignRenderState({ id: design.id });
      if (state.ok && state.data.renderAssetId && state.data.renderedAt && Date.parse(state.data.renderedAt) >= startedAt - 1000) {
        const assetId = state.data.renderAssetId;
        setRender({ status: "ready", assetId });
        toast.success("Saved to Assets", { description: "A full-resolution JPEG is ready to use in posts.", action: { label: "Download", onClick: () => download(`/api/assets/${assetId}`, `${slugify(name)}.jpg`) } });
        return;
      }
    }
    setRender({ status: "failed" });
    toast.error("Rendering is taking longer than usual", { description: "The render worker may be offline. You can still download the PNG directly." });
  };

  const presetInfo = getPreset(preset);

  return (
    <div className="flex h-[calc(100dvh-4rem)] flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-bg-elevated/70 px-3 backdrop-blur-xl">
        <Tooltip content="Back to Design Studio">
          <Button asChild variant="ghost" size="icon"><Link href="/studio"><ArrowLeft /></Link></Button>
        </Tooltip>
        <div className="flex min-w-0 items-center gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={(e) => void rename(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            maxLength={120}
            aria-label="Design name"
            className="h-8 w-[min(280px,30vw)] min-w-0 truncate rounded-lg border border-transparent bg-transparent px-2 text-sm font-semibold text-fg outline-none hover:border-border focus:border-primary/50 focus:bg-white/[0.03]"
          />
          {presetInfo && <Badge className="hidden xl:inline-flex">{presetInfo.label} · {presetInfo.width}×{presetInfo.height}</Badge>}
          {design.createdBy === "riavelon" && <Badge tone="primary" className="hidden md:inline-flex"><Sparkles /> Made by Riavelon</Badge>}
          {design.assignment && (
            <Link href={`/assignments/${design.assignment.id}`} className="hidden items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[11px] text-accent transition-colors hover:bg-accent/20 lg:inline-flex">
              <KanbanSquare className="size-3" /> #{design.assignment.number} · <span className="max-w-[180px] truncate">{design.assignment.title}</span>
            </Link>
          )}
        </div>

        <HistoryAndZoom />

        <div className="ml-auto flex items-center gap-2">
          <SaveIndicator onRetry={() => void saveNow()} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="primary" size="sm" disabled={render.status === "rendering"}>
                {render.status === "rendering" ? <Loader2 className="animate-spin" /> : <Download />}
                {render.status === "rendering" ? "Rendering…" : "Export"}
                <ChevronDown className="opacity-70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-64">
              <DropdownMenuLabel>Download now</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => void downloadLocal("png")}><FileImage /> PNG · full resolution</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void downloadLocal("jpeg")}><ImageDown /> JPG · smaller file</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>For posts</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => void saveToAssets()}>
                <CloudUpload />
                <div>
                  <div className="text-fg">Save to Assets</div>
                  <div className="text-[11px] text-fg-subtle">Rendered on the server, ready to publish</div>
                </div>
              </DropdownMenuItem>
              {render.status === "ready" && (
                <DropdownMenuItem onSelect={() => download(`/api/assets/${render.assetId}`, `${slugify(name)}.jpg`)}>
                  <Check className="text-success" /> Download saved render
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="hidden lg:flex"><LeftPanel kit={kit} presetId={preset} /></div>
        <div className="relative flex min-w-0 flex-1 flex-col">
          <CanvasStage kit={kit} />
          <p className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/50 px-3 py-1 text-[11px] text-fg-muted backdrop-blur lg:hidden">
            <MonitorSmartphone className="size-3.5" /> Open on a larger screen for the full editor
          </p>
        </div>
        <div className="hidden md:flex"><PropertiesPanel kit={kit} onPresetChange={onPresetChange} /></div>
      </div>
    </div>
  );
}

function HistoryAndZoom() {
  const { canUndo, canRedo, undo, redo, zoom, fit, setZoom } = useEditor(
    useShallow((s) => ({ canUndo: s.past.length > 0, canRedo: s.future.length > 0, undo: s.undo, redo: s.redo, zoom: s.zoom, fit: s.fit, setZoom: s.setZoom })),
  );
  return (
    <div className="mx-auto hidden items-center gap-1 sm:flex">
      <Tooltip content="Undo (Ctrl+Z)"><Button variant="ghost" size="icon-sm" onClick={undo} disabled={!canUndo}><Undo2 /></Button></Tooltip>
      <Tooltip content="Redo (Ctrl+Shift+Z)"><Button variant="ghost" size="icon-sm" onClick={redo} disabled={!canRedo}><Redo2 /></Button></Tooltip>
      <div className="mx-2 h-5 w-px bg-border" />
      <Tooltip content="Zoom out (Ctrl −)"><Button variant="ghost" size="icon-sm" onClick={() => setZoom(zoom / 1.2)}><Minus /></Button></Tooltip>
      <span className="w-12 text-center font-mono text-xs text-fg-muted tabular-nums">{Math.round(zoom * 100)}%</span>
      <Tooltip content="Zoom in (Ctrl +)"><Button variant="ghost" size="icon-sm" onClick={() => setZoom(zoom * 1.2)}><Plus /></Button></Tooltip>
      <Tooltip content="Fit to screen (Ctrl 0)"><Button variant="ghost" size="icon-sm" className={cn(fit && "text-primary")} onClick={() => setZoom(zoom, true)}><Maximize /></Button></Tooltip>
    </div>
  );
}

function SaveIndicator({ onRetry }: { onRetry: () => void }) {
  const save = useEditor((s) => s.save);
  if (save === "error")
    return (
      <button type="button" onClick={onRetry} className="flex items-center gap-1.5 text-xs text-danger hover:underline">
        <AlertCircle className="size-3.5" /> Not saved · retry
      </button>
    );
  return (
    <span className="hidden items-center gap-1.5 text-xs text-fg-subtle sm:flex">
      {save === "saving" ? <Loader2 className="size-3.5 animate-spin" /> : save === "dirty" ? <span className="size-1.5 rounded-full bg-warning" /> : <Check className="size-3.5 text-success" />}
      {save === "saving" ? "Saving…" : save === "dirty" ? "Unsaved changes" : "All changes saved"}
    </span>
  );
}

function useKeyboardShortcuts(saveNow: () => Promise<boolean>) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true'], [role='dialog'], [role='menu'], [role='listbox']")) return;
      const s = useEditor.getState();
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      const editable = s.selection.filter((id) => !s.doc.elements.find((e) => e.id === id)?.locked);

      if (mod && key === "z") s[event.shiftKey ? "redo" : "undo"]();
      else if (mod && key === "y") s.redo();
      else if (mod && key === "s") void saveNow();
      else if (mod && key === "d") s.duplicate(s.selection);
      else if (mod && key === "a") s.select(s.doc.elements.filter((e) => !e.locked && !e.hidden).map((e) => e.id));
      else if (mod && (key === "=" || key === "+")) s.setZoom(s.zoom * 1.2);
      else if (mod && key === "-") s.setZoom(s.zoom / 1.2);
      else if (mod && key === "0") s.setZoom(s.zoom, true);
      else if (mod && key === "]") s.arrange(s.selection, event.shiftKey ? "front" : "forward");
      else if (mod && key === "[") s.arrange(s.selection, event.shiftKey ? "back" : "backward");
      else if (key === "delete" || key === "backspace") s.removeElements(editable);
      else if (key === "escape") s.select([]);
      else if (key.startsWith("arrow") && editable.length) {
        const step = event.shiftKey ? 10 : 1;
        const dx = key === "arrowleft" ? -step : key === "arrowright" ? step : 0;
        const dy = key === "arrowup" ? -step : key === "arrowdown" ? step : 0;
        const patches: Record<string, ElementPatch> = {};
        for (const id of editable) {
          const el = s.doc.elements.find((e) => e.id === id)!;
          patches[id] = { x: el.x + dx, y: el.y + dy };
        }
        s.updateElements(patches, "nudge");
      } else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saveNow]);
}
