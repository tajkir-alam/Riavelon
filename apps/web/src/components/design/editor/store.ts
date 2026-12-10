"use client";

import { create } from "zustand";
import type { DesignDocument, DesignElement, Fill, ImageElement, ShapeElement, SvgElement, TextElement } from "@riavelon/core/design";

export type ElementPatch = Partial<TextElement> | Partial<ShapeElement> | Partial<ImageElement> | Partial<SvgElement>;
export type SaveState = "saved" | "dirty" | "saving" | "error";

const HISTORY_LIMIT = 100;
const COALESCE_MS = 700;

type EditorState = {
  doc: DesignDocument;
  selection: string[];
  past: DesignDocument[];
  future: DesignDocument[];
  lastKey: string | null;
  lastAt: number;
  zoom: number;
  fit: boolean;
  save: SaveState;

  init: (doc: DesignDocument) => void;
  /** Applies a new document. Changes sharing a `key` within a short window become one undo step. */
  commit: (doc: DesignDocument, key?: string) => void;
  updateElements: (patches: Record<string, ElementPatch>, key?: string) => void;
  updateElement: (id: string, patch: ElementPatch, key?: string) => void;
  setBackground: (fill: Fill, key?: string) => void;
  addElements: (elements: DesignElement[]) => void;
  removeElements: (ids: string[]) => void;
  duplicate: (ids: string[]) => void;
  reorder: (id: string, toIndex: number) => void;
  arrange: (ids: string[], to: "forward" | "backward" | "front" | "back") => void;
  select: (ids: string[]) => void;
  undo: () => void;
  redo: () => void;
  setZoom: (zoom: number, fit?: boolean) => void;
  setSave: (save: SaveState) => void;
};

export const newElementId = () => `el_${Math.random().toString(36).slice(2, 10)}`;

export const useEditor = create<EditorState>((set, get) => ({
  doc: { version: 1, width: 1080, height: 1080, background: "$light", elements: [] },
  selection: [],
  past: [],
  future: [],
  lastKey: null,
  lastAt: 0,
  zoom: 0.5,
  fit: true,
  save: "saved",

  init: (doc) => set({ doc, selection: [], past: [], future: [], lastKey: null, lastAt: 0, fit: true, save: "saved" }),

  commit: (doc, key) => {
    const { doc: current, past, lastKey, lastAt } = get();
    if (doc === current) return;
    const now = Date.now();
    const coalesce = Boolean(key) && key === lastKey && now - lastAt < COALESCE_MS;
    const ids = new Set(doc.elements.map((e) => e.id));
    set({
      doc,
      past: coalesce ? past : [...past, current].slice(-HISTORY_LIMIT),
      future: [],
      lastKey: key ?? null,
      lastAt: now,
      selection: get().selection.filter((id) => ids.has(id)),
      save: "dirty",
    });
  },

  updateElements: (patches, key) => {
    const { doc, commit } = get();
    let changed = false;
    const elements = doc.elements.map((el) => {
      const patch = patches[el.id];
      if (!patch) return el;
      changed = true;
      return { ...el, ...patch } as DesignElement;
    });
    if (changed) commit({ ...doc, elements }, key);
  },

  updateElement: (id, patch, key) => get().updateElements({ [id]: patch }, key),

  setBackground: (background, key) => get().commit({ ...get().doc, background }, key),

  addElements: (added) => {
    const { doc, commit } = get();
    commit({ ...doc, elements: [...doc.elements, ...added] });
    set({ selection: added.map((e) => e.id) });
  },

  removeElements: (ids) => {
    if (!ids.length) return;
    const { doc, commit } = get();
    const drop = new Set(ids);
    commit({ ...doc, elements: doc.elements.filter((e) => !drop.has(e.id) || e.locked) });
  },

  duplicate: (ids) => {
    const { doc, commit } = get();
    const offset = Math.round(Math.min(doc.width, doc.height) * 0.02);
    const copies: DesignElement[] = [];
    const elements = doc.elements.flatMap((el) => {
      if (!ids.includes(el.id)) return [el];
      const copy = { ...el, id: newElementId(), x: el.x + offset, y: el.y + offset, locked: false, name: el.name ? `${el.name} copy` : undefined } as DesignElement;
      copies.push(copy);
      return [el, copy];
    });
    if (!copies.length) return;
    commit({ ...doc, elements });
    set({ selection: copies.map((c) => c.id) });
  },

  reorder: (id, toIndex) => {
    const { doc, commit } = get();
    const from = doc.elements.findIndex((e) => e.id === id);
    if (from < 0 || from === toIndex) return;
    const elements = [...doc.elements];
    const [moved] = elements.splice(from, 1);
    elements.splice(Math.max(0, Math.min(elements.length, toIndex)), 0, moved);
    commit({ ...doc, elements });
  },

  arrange: (ids, to) => {
    const { doc, commit } = get();
    const picked = new Set(ids);
    let elements = [...doc.elements];
    if (to === "front") elements = [...elements.filter((e) => !picked.has(e.id)), ...elements.filter((e) => picked.has(e.id))];
    else if (to === "back") elements = [...elements.filter((e) => picked.has(e.id)), ...elements.filter((e) => !picked.has(e.id))];
    else if (to === "forward") {
      for (let i = elements.length - 2; i >= 0; i--) if (picked.has(elements[i].id) && !picked.has(elements[i + 1].id)) [elements[i], elements[i + 1]] = [elements[i + 1], elements[i]];
    } else {
      for (let i = 1; i < elements.length; i++) if (picked.has(elements[i].id) && !picked.has(elements[i - 1].id)) [elements[i], elements[i - 1]] = [elements[i - 1], elements[i]];
    }
    commit({ ...doc, elements });
  },

  select: (ids) => {
    const current = get().selection;
    if (ids.length === current.length && ids.every((id, i) => id === current[i])) return;
    set({ selection: ids });
  },

  undo: () => {
    const { past, doc, future } = get();
    const previous = past.at(-1);
    if (!previous) return;
    set({ doc: previous, past: past.slice(0, -1), future: [doc, ...future], lastKey: null, save: "dirty", selection: [] });
  },

  redo: () => {
    const { past, doc, future } = get();
    const next = future[0];
    if (!next) return;
    set({ doc: next, past: [...past, doc], future: future.slice(1), lastKey: null, save: "dirty", selection: [] });
  },

  setZoom: (zoom, fit = false) => set({ zoom: Math.max(0.05, Math.min(4, zoom)), fit }),
  setSave: (save) => set({ save }),
}));

export function selectedElements(state: Pick<EditorState, "doc" | "selection">) {
  return state.selection.map((id) => state.doc.elements.find((e) => e.id === id)).filter((e): e is DesignElement => Boolean(e));
}
