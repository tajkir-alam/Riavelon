"use client";

import { createContext, useContext } from "react";
import { createStore, useStore } from "zustand";
import { projectDuration, type VideoProject } from "@riavelon/core/video";
import type { AssetDTO } from "@/features/assets/dto";
import type { VideoRenderState } from "@/features/videos/dto";

const HISTORY_LIMIT = 100;

export type SaveState = "saved" | "dirty" | "saving" | "error";

export type EditorState = {
  videoId: string;
  name: string;
  project: VideoProject;
  /** Bumped on every committed or live change; autosave watches it. */
  revision: number;
  past: VideoProject[];
  future: VideoProject[];
  selectedId: string | null;
  time: number;
  playing: boolean;
  zoom: number;
  snapping: boolean;
  save: SaveState;
  render: VideoRenderState;
  /** Revision that the current render was started from, when it was started in this session. */
  renderRevision: number | null;
  savedAt: string;
  assets: Record<string, AssetDTO>;

  /** Apply a change without a history entry (used while dragging). */
  preview: (project: VideoProject) => void;
  /** Apply a change as one undoable step; `base` is the state before a drag began. */
  commit: (project: VideoProject, base?: VideoProject) => void;
  undo: () => void;
  redo: () => void;
  select: (id: string | null) => void;
  seek: (time: number) => void;
  setPlaying: (playing: boolean) => void;
  setZoom: (zoom: number) => void;
  toggleSnapping: () => void;
  setSave: (save: SaveState) => void;
  setRender: (render: VideoRenderState) => void;
  setName: (name: string) => void;
  addAssets: (assets: AssetDTO[]) => void;
};

export type EditorInit = Pick<EditorState, "videoId" | "name" | "project" | "render" | "savedAt"> & { assets: AssetDTO[] };

export const MIN_ZOOM = 12;
export const MAX_ZOOM = 400;

export function createEditorStore(init: EditorInit) {
  return createStore<EditorState>()((set, get) => ({
    videoId: init.videoId,
    name: init.name,
    project: init.project,
    revision: 0,
    past: [],
    future: [],
    selectedId: null,
    time: 0,
    playing: false,
    zoom: 60,
    snapping: true,
    save: "saved",
    render: init.render,
    renderRevision: null,
    savedAt: init.savedAt,
    assets: Object.fromEntries(init.assets.map((a) => [a.id, a])),

    preview: (project) => set((s) => ({ project, revision: s.revision + 1, save: "dirty" })),
    commit: (project, base) =>
      set((s) => {
        const before = base ?? s.project;
        if (before === project) return {};
        return { project, past: [...s.past, before].slice(-HISTORY_LIMIT), future: [], revision: s.revision + 1, save: "dirty" };
      }),
    undo: () =>
      set((s) => {
        const previous = s.past.at(-1);
        if (!previous) return {};
        return { project: previous, past: s.past.slice(0, -1), future: [s.project, ...s.future], revision: s.revision + 1, save: "dirty" };
      }),
    redo: () =>
      set((s) => {
        const [next, ...rest] = s.future;
        if (!next) return {};
        return { project: next, past: [...s.past, s.project], future: rest, revision: s.revision + 1, save: "dirty" };
      }),
    select: (selectedId) => set({ selectedId }),
    seek: (time) => set({ time: Math.max(0, Math.min(time, Math.max(projectDuration(get().project), 0))) }),
    setPlaying: (playing) => set({ playing }),
    setZoom: (zoom) => set({ zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom)) }),
    toggleSnapping: () => set((s) => ({ snapping: !s.snapping })),
    setSave: (save) => set({ save }),
    setRender: (render) => set({ render }),
    setName: (name) => set({ name }),
    addAssets: (assets) => set((s) => ({ assets: { ...s.assets, ...Object.fromEntries(assets.map((a) => [a.id, a])) } })),
  }));
}

export type EditorStore = ReturnType<typeof createEditorStore>;

export const EditorContext = createContext<EditorStore | null>(null);

export function useEditorStore(): EditorStore {
  const store = useContext(EditorContext);
  if (!store) throw new Error("useEditor must be used inside the video editor");
  return store;
}

export function useEditor<T>(selector: (state: EditorState) => T): T {
  return useStore(useEditorStore(), selector);
}
