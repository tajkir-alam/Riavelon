import { cache, Ellipse, FabricImage, Gradient, Group, loadSVGFromString, Rect, Shadow, Textbox, util, type FabricObject, type TFiller } from "fabric";
import { nearestWeight, type DesignElement, type Fill, type ImageElement, type Shadow as DesignShadow, type ShapeElement, type SvgElement, type TextElement } from "@riavelon/core/design";

export type BuildMode = "edit" | "export";
export type BuildContext = { mode: BuildMode; renderToken?: string };

/** What the editor needs to translate a transformed Fabric object back into document geometry. */
export type ObjectMeta = { id: string; baseScaleX: number; baseScaleY: number; baseWidth: number; offsetY: number };

const META = new WeakMap<FabricObject, ObjectMeta>();
export const metaOf = (obj: FabricObject) => META.get(obj);

/** Fabric multiplies line height by this to leave room for ascenders; documents use CSS-like line heights. */
const FABRIC_LINE_HEIGHT = 1.13;

export function assetUrl(assetId: string, renderToken?: string) {
  return `/api/assets/${encodeURIComponent(assetId)}${renderToken ? `?rt=${encodeURIComponent(renderToken)}` : ""}`;
}

const images = new Map<string, Promise<HTMLImageElement>>();

function loadImage(url: string) {
  let pending = images.get(url);
  if (!pending) {
    pending = util.loadImage(url, { crossOrigin: "anonymous" });
    pending.catch(() => images.delete(url));
    images.set(url, pending);
  }
  return pending;
}

const loadedFaces = new Set<string>();

export async function ensureFont(family: string, weight: number, italic = false) {
  const key = `${family}:${weight}:${italic}`;
  if (loadedFaces.has(key) || typeof document === "undefined" || !document.fonts) return;
  const descriptor = `${italic ? "italic " : ""}${weight} 64px "${family}"`;
  try {
    await Promise.race([document.fonts.load(descriptor), new Promise((resolve) => setTimeout(resolve, 6000))]);
  } catch {
    // An unavailable font falls back to the system font; the design still renders.
  }
  loadedFaces.add(key);
  cache.clearFontCache(family);
}

export function toFabricFill(fill: Fill): string | TFiller {
  if (typeof fill === "string") return fill;
  const colorStops = [...fill.stops].sort((a, b) => a.offset - b.offset).map((s) => ({ offset: s.offset, color: s.color }));
  if (fill.type === "radial") {
    return new Gradient<"radial">({ type: "radial", gradientUnits: "percentage", coords: { x1: 0.5, y1: 0.5, r1: 0, x2: 0.5, y2: 0.5, r2: 0.5 }, colorStops });
  }
  const rad = (fill.angle * Math.PI) / 180;
  const dx = Math.cos(rad) / 2;
  const dy = Math.sin(rad) / 2;
  return new Gradient<"linear">({ type: "linear", gradientUnits: "percentage", coords: { x1: 0.5 - dx, y1: 0.5 - dy, x2: 0.5 + dx, y2: 0.5 + dy }, colorStops });
}

function toShadow(shadow?: DesignShadow) {
  return shadow ? new Shadow({ color: shadow.color, blur: shadow.blur, offsetX: shadow.x, offsetY: shadow.y, nonScaling: false }) : null;
}

/** Centres the object on its element box (rotated around the box centre) and remembers how it was built. */
function place(obj: FabricObject, el: DesignElement, offsetY = 0) {
  const rad = (el.rotation * Math.PI) / 180;
  obj.set({
    originX: "center",
    originY: "center",
    left: el.x + el.width / 2 - Math.sin(rad) * offsetY,
    top: el.y + el.height / 2 + Math.cos(rad) * offsetY,
    angle: el.rotation,
    opacity: el.opacity,
    visible: !el.hidden,
  });
  obj.setCoords();
  META.set(obj, { id: el.id, baseScaleX: obj.scaleX, baseScaleY: obj.scaleY, baseWidth: obj.width, offsetY });
  return obj;
}

function fitText(box: Textbox, el: TextElement) {
  let size = el.fontSize;
  const min = el.fontSize * 0.2;
  for (let i = 0; i < 48 && size > min && (box.height > el.height + 0.5 || box.width > el.width + 0.5); i++) {
    size *= 0.95;
    box.set({ fontSize: size, width: el.width });
    box.initDimensions();
  }
}

async function buildText(el: TextElement) {
  const weight = nearestWeight(el.fontFamily, el.fontWeight);
  await ensureFont(el.fontFamily, weight, Boolean(el.italic));
  const stroked = Boolean(el.stroke && el.strokeWidth);
  const box = new Textbox(el.uppercase ? el.text.toUpperCase() : el.text, {
    width: el.width,
    fontFamily: el.fontFamily,
    fontSize: el.fontSize,
    fontWeight: weight,
    fontStyle: el.italic ? "italic" : "normal",
    fill: el.fill,
    textAlign: el.align,
    lineHeight: el.lineHeight / FABRIC_LINE_HEIGHT,
    charSpacing: el.letterSpacing * 1000,
    underline: Boolean(el.underline),
    stroke: stroked ? el.stroke : undefined,
    strokeWidth: stroked ? el.strokeWidth : 0,
    strokeLineJoin: "round",
    paintFirst: "stroke",
    shadow: toShadow(el.shadow),
  });
  if (el.autoFit) fitText(box, el);
  const slack = (el.height - box.height) / 2;
  const align = el.verticalAlign ?? "middle";
  const offsetY = align === "top" ? -slack : align === "bottom" ? slack : 0;
  return place(box, el, offsetY);
}

function buildShape(el: ShapeElement) {
  const sw = el.stroke ? (el.strokeWidth ?? 0) : 0;
  const w = Math.max(1, el.width - sw);
  const h = Math.max(1, el.height - sw);
  const common = { fill: toFabricFill(el.fill), stroke: sw ? el.stroke : undefined, strokeWidth: sw, shadow: toShadow(el.shadow) };
  if (el.type === "ellipse") return place(new Ellipse({ rx: w / 2, ry: h / 2, ...common }), el);
  const radius = Math.min(el.radius ?? 0, w / 2, h / 2);
  return place(new Rect({ width: w, height: h, rx: radius, ry: radius, ...common }), el);
}

export function placeholderObject(el: DesignElement, failed = false) {
  const radius = "radius" in el && el.radius ? Math.min(el.radius, el.width / 2, el.height / 2) : 0;
  const rect = new Rect({
    width: el.width,
    height: el.height,
    rx: radius,
    ry: radius,
    fill: failed ? "rgba(251,113,133,0.12)" : "rgba(139,124,255,0.14)",
    stroke: failed ? "rgba(251,113,133,0.7)" : "rgba(139,124,255,0.7)",
    strokeWidth: 2,
    strokeDashArray: [14, 10],
    strokeUniform: true,
  });
  return place(rect, el);
}

async function buildImage(el: ImageElement, ctx: BuildContext) {
  const url = el.assetId ? assetUrl(el.assetId, ctx.renderToken) : el.src;
  if (!url) return ctx.mode === "edit" ? placeholderObject(el) : null;
  let img: HTMLImageElement;
  try {
    img = await loadImage(url);
  } catch {
    if (ctx.mode === "export") console.warn(`[design] image ${el.assetId ?? el.src} could not be loaded`);
    return ctx.mode === "edit" ? placeholderObject(el, true) : null;
  }
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const scale = el.fit === "cover" ? Math.max(el.width / iw, el.height / ih) : Math.min(el.width / iw, el.height / ih);
  const width = el.fit === "cover" ? el.width / scale : iw;
  const height = el.fit === "cover" ? el.height / scale : ih;
  const image = new FabricImage(img, {
    width,
    height,
    cropX: el.fit === "cover" ? (iw - width) / 2 : 0,
    cropY: el.fit === "cover" ? (ih - height) / 2 : 0,
    scaleX: scale,
    scaleY: scale,
  });
  const radius = Math.min(el.radius ?? 0, (width * scale) / 2, (height * scale) / 2);
  if (radius > 0) image.clipPath = new Rect({ width, height, rx: radius / scale, ry: radius / scale, originX: "center", originY: "center", left: 0, top: 0 });

  const sw = el.stroke ? (el.strokeWidth ?? 0) : 0;
  if (!sw) {
    image.set({ shadow: toShadow(el.shadow) });
    return place(image, el);
  }
  image.set({ left: 0, top: 0 });
  const ring = new Rect({ left: 0, top: 0, width: width * scale - sw, height: height * scale - sw, rx: radius, ry: radius, fill: "transparent", stroke: el.stroke, strokeWidth: sw });
  return place(new Group([image, ring], { shadow: toShadow(el.shadow), subTargetCheck: false, interactive: false }), el);
}

/** Adds an invisible rect covering the viewBox, so the parsed group maps exactly onto the element box. */
function withViewBoxFrame(markup: string) {
  const viewBox = markup.match(/viewBox="([-\d.\s]+)"/)?.[1]?.trim().split(/\s+/).map(Number);
  if (!viewBox || viewBox.length !== 4 || viewBox.some(Number.isNaN)) return markup;
  const [x, y, w, h] = viewBox;
  return markup.replace(/<svg([^>]*)>/, `<svg$1><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="none"/>`);
}

async function buildSvg(el: SvgElement, ctx: BuildContext) {
  try {
    const { objects, options } = await loadSVGFromString(withViewBoxFrame(el.markup));
    const parts = objects.filter((o): o is NonNullable<typeof o> => Boolean(o)) as FabricObject[];
    if (!parts.length) throw new Error("empty svg");
    const group = util.groupSVGElements(parts, options);
    group.set({ scaleX: el.width / (group.width || 1), scaleY: el.height / (group.height || 1) });
    return place(group, el);
  } catch {
    return ctx.mode === "edit" ? placeholderObject(el, true) : null;
  }
}

/** Turns one resolved design element (no brand tokens left) into a Fabric object. */
export async function buildObject(el: DesignElement, ctx: BuildContext): Promise<FabricObject | null> {
  switch (el.type) {
    case "text":
      return buildText(el);
    case "rect":
    case "ellipse":
      return buildShape(el);
    case "image":
      return buildImage(el, ctx);
    case "svg":
      return buildSvg(el, ctx);
  }
}

export function buildBackground(fill: Fill, width: number, height: number) {
  const rect = new Rect({ left: width / 2, top: height / 2, width, height, fill: toFabricFill(fill), selectable: false, evented: false, hoverCursor: "default", strokeWidth: 0 });
  META.set(rect, { id: "__background", baseScaleX: 1, baseScaleY: 1, baseWidth: width, offsetY: 0 });
  return rect;
}
