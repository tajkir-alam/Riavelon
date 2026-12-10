"use client";

import { useEffect, useRef, useState } from "react";
import { ActiveSelection, Canvas, InteractiveFabricObject, Textbox, util, type FabricObject } from "fabric";
import { resolveElementTokens, resolveFill, type DesignElement, type Fill } from "@riavelon/core/design";
import type { BrandKit } from "@riavelon/core/domain";
import { buildBackground, buildObject, metaOf, placeholderObject, type ObjectMeta } from "../engine/objects";
import { useEditor, type ElementPatch } from "./store";

type Rendered = { el: DesignElement; obj: FabricObject };
type Guides = { x: number[]; y: number[] };

const SNAP_PX = 6;
const round = (n: number) => Math.round(n * 10) / 10;

InteractiveFabricObject.ownDefaults = {
  ...InteractiveFabricObject.ownDefaults,
  borderColor: "#8b7cff",
  borderScaleFactor: 1.5,
  cornerColor: "#ffffff",
  cornerStrokeColor: "#8b7cff",
  cornerStyle: "circle",
  cornerSize: 11,
  transparentCorners: false,
  padding: 0,
};

function normalizeAngle(angle: number) {
  const a = ((angle % 360) + 360) % 360;
  return round(a > 180 ? a - 360 : a);
}

/** Converts a transformed object back into document geometry (box rotated around its centre). */
function geometryPatch(obj: FabricObject, el: DesignElement, meta: ObjectMeta): ElementPatch {
  const d = util.qrDecompose(obj.calcTransformMatrix());
  const angle = normalizeAngle(d.angle);
  const rad = (angle * Math.PI) / 180;
  if (el.type === "text" && obj instanceof Textbox) {
    const k = Math.abs(d.scaleY / meta.baseScaleY);
    const widthChanged = Math.abs(obj.width - meta.baseWidth) > 0.5;
    const width = (widthChanged ? obj.width : el.width) * k;
    const height = el.height * k;
    const offset = meta.offsetY * k;
    const cx = d.translateX + Math.sin(rad) * offset;
    const cy = d.translateY - Math.cos(rad) * offset;
    return { x: round(cx - width / 2), y: round(cy - height / 2), width: round(width), height: round(height), rotation: angle, ...(Math.abs(k - 1) > 0.001 ? { fontSize: round(el.fontSize * k) } : {}) };
  }
  const width = el.width * Math.abs(d.scaleX / meta.baseScaleX);
  const height = el.height * Math.abs(d.scaleY / meta.baseScaleY);
  return { x: round(d.translateX - width / 2), y: round(d.translateY - height / 2), width: round(width), height: round(height), rotation: angle };
}

function bounds(obj: FabricObject) {
  const pts = obj.getCoords();
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

function applyInteractivity(obj: FabricObject, el: DesignElement) {
  const locked = Boolean(el.locked);
  obj.set({
    selectable: !el.hidden,
    evented: !el.hidden,
    lockMovementX: locked,
    lockMovementY: locked,
    lockScalingX: locked,
    lockScalingY: locked,
    lockRotation: locked,
    hasControls: !locked,
    lockScalingFlip: true,
    hoverCursor: locked ? "default" : "move",
  });
  if (obj instanceof Textbox) {
    obj.setControlsVisibility({ mt: false, mb: false });
    obj.set({ editable: !locked });
  }
}

export function CanvasStage({ kit }: { kit: BrandKit }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<Canvas | null>(null);
  const rendered = useRef(new Map<string, Rendered>());
  const background = useRef<{ fill: Fill; obj: FabricObject } | null>(null);
  const applyingSelection = useRef(false);
  const snapTargets = useRef<Guides | null>(null);
  const [guides, setGuides] = useState<Guides>({ x: [], y: [] });
  const [ready, setReady] = useState(false);

  const doc = useEditor((s) => s.doc);
  const zoom = useEditor((s) => s.zoom);
  const selection = useEditor((s) => s.selection);

  useEffect(() => {
    const mount = mountRef.current!;
    const element = document.createElement("canvas");
    mount.appendChild(element);
    const canvas = new Canvas(element, {
      preserveObjectStacking: true,
      enableRetinaScaling: true,
      selectionColor: "rgba(139,124,255,0.08)",
      selectionBorderColor: "#8b7cff",
      selectionLineWidth: 1,
      stopContextMenu: true,
      targetFindTolerance: 4,
    });
    canvasRef.current = canvas;
    const store = useEditor.getState;

    const syncSelectionFromCanvas = () => {
      if (applyingSelection.current) return;
      const ids = canvas.getActiveObjects().map((o) => metaOf(o)?.id).filter((id): id is string => Boolean(id) && id !== "__background");
      store().select(ids);
    };
    canvas.on("selection:created", syncSelectionFromCanvas);
    canvas.on("selection:updated", syncSelectionFromCanvas);
    canvas.on("selection:cleared", syncSelectionFromCanvas);

    canvas.on("object:modified", ({ target }) => {
      const objects = target instanceof ActiveSelection ? target.getObjects() : [target];
      const patches: Record<string, ElementPatch> = {};
      for (const obj of objects) {
        const meta = metaOf(obj);
        const entry = meta && rendered.current.get(meta.id);
        if (meta && entry) patches[meta.id] = geometryPatch(obj, entry.el, meta);
      }
      store().updateElements(patches);
      snapTargets.current = null;
      setGuides({ x: [], y: [] });
    });

    canvas.on("text:editing:exited", ({ target }) => {
      const meta = metaOf(target);
      const entry = meta && rendered.current.get(meta.id);
      if (!meta || !entry || entry.el.type !== "text") return;
      const text = target.text ?? "";
      const original = entry.el.uppercase ? entry.el.text.toUpperCase() : entry.el.text;
      if (text !== original) store().updateElement(meta.id, { text }, "text");
    });

    canvas.on("object:moving", ({ target }) => {
      const z = canvas.getZoom();
      const threshold = SNAP_PX / z;
      if (!snapTargets.current) {
        const { width, height } = store().doc;
        const moving = new Set(target instanceof ActiveSelection ? target.getObjects() : [target]);
        const x = [0, width / 2, width];
        const y = [0, height / 2, height];
        for (const { obj } of rendered.current.values()) {
          if (moving.has(obj) || !obj.visible) continue;
          const b = bounds(obj);
          x.push(b.minX, (b.minX + b.maxX) / 2, b.maxX);
          y.push(b.minY, (b.minY + b.maxY) / 2, b.maxY);
        }
        snapTargets.current = { x, y };
      }
      const b = bounds(target);
      const snap = (edges: number[], lines: number[]) => {
        let best: { delta: number; line: number } | null = null;
        for (const edge of edges) for (const line of lines) {
          const delta = line - edge;
          if (Math.abs(delta) <= threshold && (!best || Math.abs(delta) < Math.abs(best.delta))) best = { delta, line };
        }
        return best;
      };
      const sx = snap([b.minX, (b.minX + b.maxX) / 2, b.maxX], snapTargets.current.x);
      const sy = snap([b.minY, (b.minY + b.maxY) / 2, b.maxY], snapTargets.current.y);
      if (sx) target.set({ left: target.left + sx.delta });
      if (sy) target.set({ top: target.top + sy.delta });
      target.setCoords();
      setGuides({ x: sx ? [sx.line] : [], y: sy ? [sy.line] : [] });
    });

    canvas.on("mouse:up", () => {
      snapTargets.current = null;
      setGuides({ x: [], y: [] });
    });

    // eslint-disable-next-line react-hooks/set-state-in-effect -- the fabric canvas only exists once this effect has run
    setReady(true);
    const map = rendered.current;
    return () => {
      canvasRef.current = null;
      map.clear();
      background.current = null;
      void canvas.dispose();
      mount.replaceChildren();
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !ready) return;
    canvas.setDimensions({ width: Math.round(doc.width * zoom), height: Math.round(doc.height * zoom) });
    canvas.setZoom(zoom);
    canvas.requestRenderAll();
  }, [ready, zoom, doc.width, doc.height]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !ready) return;
    const current = () => useEditor.getState().doc;

    const syncBackground = () => {
      const fill = resolveFill(doc.background, kit.colors);
      const same = background.current && JSON.stringify(background.current.fill) === JSON.stringify(fill) && background.current.obj.width === doc.width && background.current.obj.height === doc.height;
      if (same) return;
      if (background.current) canvas.remove(background.current.obj);
      const obj = buildBackground(fill, doc.width, doc.height);
      canvas.insertAt(0, obj);
      background.current = { fill, obj };
    };

    const order = () => {
      const elements = current().elements;
      elements.forEach((el, i) => {
        const entry = rendered.current.get(el.id);
        if (entry && canvas.getObjects().indexOf(entry.obj) !== i + 1) canvas.moveObjectTo(entry.obj, i + 1);
      });
    };

    syncBackground();
    const ids = new Set(doc.elements.map((e) => e.id));
    for (const [id, entry] of rendered.current) {
      if (ids.has(id)) continue;
      if (canvas.getActiveObjects().includes(entry.obj)) {
        applyingSelection.current = true;
        canvas.discardActiveObject();
        applyingSelection.current = false;
      }
      canvas.remove(entry.obj);
      rendered.current.delete(id);
    }
    const changed = doc.elements.filter((el) => rendered.current.get(el.id)?.el !== el);

    void Promise.all(
      changed.map(async (el) => {
        const obj = (await buildObject(resolveElementTokens(el, kit), { mode: "edit" })) ?? placeholderObject(el, true);
        if (current().elements.find((e) => e.id === el.id) !== el) return;
        const previous = rendered.current.get(el.id);
        const wasActive = previous && canvas.getActiveObjects().includes(previous.obj);
        if (wasActive) {
          applyingSelection.current = true;
          canvas.discardActiveObject();
          applyingSelection.current = false;
        }
        if (previous) canvas.remove(previous.obj);
        applyInteractivity(obj, el);
        canvas.add(obj);
        rendered.current.set(el.id, { el, obj });
      }),
    ).then(() => {
      if (!canvasRef.current) return;
      order();
      selectOnCanvas(useEditor.getState().selection);
      canvas.requestRenderAll();
    });
    if (!changed.length) {
      order();
      canvas.requestRenderAll();
    }
  }, [ready, doc, kit]);

  function selectOnCanvas(ids: string[]) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const active = canvas.getActiveObjects().map((o) => metaOf(o)?.id);
    if (active.length === ids.length && ids.every((id) => active.includes(id))) return;
    const editing = canvas.getActiveObject();
    if (editing instanceof Textbox && editing.isEditing) return;
    const objects = ids.map((id) => rendered.current.get(id)?.obj).filter((o): o is FabricObject => Boolean(o && o.selectable));
    applyingSelection.current = true;
    canvas.discardActiveObject();
    if (objects.length === 1) canvas.setActiveObject(objects[0]);
    else if (objects.length > 1) canvas.setActiveObject(new ActiveSelection(objects, { canvas }));
    applyingSelection.current = false;
    canvas.requestRenderAll();
  }

  useEffect(() => {
    if (ready) selectOnCanvas(selection);
  }, [selection, ready]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const fitToHost = () => {
      const { fit, doc: current, setZoom } = useEditor.getState();
      if (!fit) return;
      const z = Math.min((host.clientWidth - 96) / current.width, (host.clientHeight - 96) / current.height);
      if (z > 0) setZoom(z, true);
    };
    fitToHost();
    const observer = new ResizeObserver(fitToHost);
    observer.observe(host);
    const unsubscribe = useEditor.subscribe((s, prev) => {
      if (s.fit && (s.fit !== prev.fit || s.doc.width !== prev.doc.width || s.doc.height !== prev.doc.height)) fitToHost();
    });
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const { zoom: z, setZoom } = useEditor.getState();
      setZoom(z * (event.deltaY > 0 ? 0.92 : 1.08));
    };
    host.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      observer.disconnect();
      unsubscribe();
      host.removeEventListener("wheel", onWheel);
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className="relative grid min-h-0 flex-1 overflow-auto bg-[radial-gradient(circle_at_center,rgb(139_124_255/0.07),transparent_70%)]"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) useEditor.getState().select([]);
      }}
    >
      <div className="m-auto p-12" onPointerDown={(event) => event.target === event.currentTarget && useEditor.getState().select([])}>
        <div className="relative shadow-[0_30px_80px_-20px_rgb(0_0_0/0.7),0_0_0_1px_rgb(255_255_255/0.08)]" style={{ width: Math.round(doc.width * zoom), height: Math.round(doc.height * zoom) }}>
          <div className="bg-checker absolute inset-0" />
          <div ref={mountRef} className="relative" />
          <div className="pointer-events-none absolute inset-0">
            {guides.x.map((x) => (
              <div key={`x${x}`} className="absolute inset-y-0 w-px bg-pink shadow-[0_0_6px_rgb(244_114_208/0.8)]" style={{ left: x * zoom }} />
            ))}
            {guides.y.map((y) => (
              <div key={`y${y}`} className="absolute inset-x-0 h-px bg-pink shadow-[0_0_6px_rgb(244_114_208/0.8)]" style={{ top: y * zoom }} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
