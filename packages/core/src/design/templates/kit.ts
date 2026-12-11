import type { BrandKit } from "../../domain";
import type { DesignDocument, DesignElement, Fill, Gradient, ImageElement, ShapeElement, SvgElement, TextElement } from "../types";

export type Layout = "square" | "portrait" | "story" | "landscape";
export type Box = { x: number; y: number; w: number; h: number };

/** The canvas a template is laid out on. `u` is 1% of the short side; every size derives from it. */
export type Frame = { W: number; H: number; layout: Layout; banner: boolean; u: number; pad: number };

export function frameOf(size: { width: number; height: number }): Frame {
  const { width: W, height: H } = size;
  const ratio = W / H;
  const layout: Layout = ratio > 1.15 ? "landscape" : ratio >= 0.88 ? "square" : ratio >= 0.62 ? "portrait" : "story";
  const u = Math.min(W, H) / 100;
  const banner = ratio >= 2.2;
  return { W, H, layout, banner, u, pad: Math.round(u * (banner ? 10 : 7)) };
}

/** Picks a value per layout; portrait falls back to square, story to portrait. */
export function by<T>(f: Frame, values: { square: T; landscape: T; portrait?: T; story?: T }): T {
  if (f.layout === "story") return values.story ?? values.portrait ?? values.square;
  if (f.layout === "portrait") return values.portrait ?? values.square;
  return values[f.layout];
}

export const uid = () => `el_${Math.random().toString(36).slice(2, 10)}`;
const r = (n: number) => Math.round(n * 10) / 10;

const base = (b: Box, extra: { name?: string; slot?: string } = {}) => ({
  id: uid(),
  x: r(b.x),
  y: r(b.y),
  width: Math.max(1, r(b.w)),
  height: Math.max(1, r(b.h)),
  rotation: 0,
  opacity: 1,
  ...extra,
});

type TextStyle = Partial<Omit<TextElement, "type" | "id" | "x" | "y" | "width" | "height" | "text">>;

export function text(b: Box, value: string, style: TextStyle = {}): TextElement {
  const { name, slot, ...rest } = style;
  return {
    ...base(b, { name, slot }),
    type: "text",
    text: value,
    fontFamily: "$body",
    fontSize: 40,
    fontWeight: 400,
    fill: "$light",
    align: "left",
    lineHeight: 1.18,
    letterSpacing: 0,
    autoFit: true,
    ...rest,
  };
}

export function headline(b: Box, value: string, style: TextStyle = {}): TextElement {
  return text(b, value, { fontFamily: "$heading", fontWeight: 800, lineHeight: 1.02, letterSpacing: -0.02, name: "Headline", ...style });
}

export function eyebrow(b: Box, value: string, style: TextStyle = {}): TextElement {
  return text(b, value, { fontWeight: 600, uppercase: true, letterSpacing: 0.18, lineHeight: 1, name: "Eyebrow", ...style });
}

type ShapeStyle = Partial<Omit<ShapeElement, "type" | "id" | "x" | "y" | "width" | "height" | "fill">>;

export function rect(b: Box, fill: Fill, style: ShapeStyle = {}): ShapeElement {
  const { name, slot, ...rest } = style;
  return { ...base(b, { name: name ?? "Rectangle", slot }), type: "rect", fill, ...rest };
}

export function ellipse(b: Box, fill: Fill, style: ShapeStyle = {}): ShapeElement {
  const { name, slot, ...rest } = style;
  return { ...base(b, { name: name ?? "Ellipse", slot }), type: "ellipse", fill, ...rest };
}

type ImageStyle = Partial<Omit<ImageElement, "type" | "id" | "x" | "y" | "width" | "height" | "assetId">>;

export function image(b: Box, assetId: string | undefined, style: ImageStyle = {}): ImageElement {
  const { name, slot, ...rest } = style;
  return { ...base(b, { name: name ?? "Image", slot }), type: "image", assetId: assetId || undefined, fit: "cover", ...rest };
}

/** An image slot. Until an image is chosen it renders as a brand gradient block, so exports never show holes. */
export function photo(b: Box, assetId: string | undefined, slot: string, style: ImageStyle & { placeholder?: Fill } = {}): DesignElement {
  const { placeholder, ...rest } = style;
  if (assetId) return image(b, assetId, { name: "Photo", slot, ...rest });
  return rect(b, placeholder ?? linear(135, "$primary", "$accent"), { name: "Photo", slot, radius: rest.radius, shadow: rest.shadow, stroke: rest.stroke, strokeWidth: rest.strokeWidth });
}

export function svg(b: Box, markup: string, name = "Decoration"): SvgElement {
  return { ...base(b, { name }), type: "svg", markup };
}

export const linear = (angle: number, ...colors: string[]): Gradient => ({
  type: "linear",
  angle,
  stops: colors.map((color, i) => ({ offset: colors.length === 1 ? 0 : i / (colors.length - 1), color })),
});

export const radial = (...colors: string[]): Gradient => ({ ...linear(0, ...colors), type: "radial" });

/** Lays boxes out top-to-bottom inside a region, shrinking them proportionally if they would overflow. */
export function stack(region: Box, heights: number[], gap: number, align: "start" | "center" | "end" = "start"): Box[] {
  const gaps = gap * Math.max(0, heights.length - 1);
  const total = heights.reduce((a, h) => a + h, 0) + gaps;
  const scale = total > region.h ? Math.max(0.2, (region.h - gaps) / (total - gaps)) : 1;
  const used = heights.reduce((a, h) => a + h * scale, 0) + gaps;
  let y = align === "start" ? region.y : align === "center" ? region.y + (region.h - used) / 2 : region.y + region.h - used;
  return heights.map((h) => {
    const box = { x: region.x, y, w: region.w, h: h * scale };
    y += h * scale + gap;
    return box;
  });
}

export const full = (f: Frame): Box => ({ x: 0, y: 0, w: f.W, h: f.H });
export const inset = (b: Box, dx: number, dy = dx): Box => ({ x: b.x + dx, y: b.y + dy, w: b.w - dx * 2, h: b.h - dy * 2 });
export const safe = (f: Frame): Box => inset(full(f), f.pad);

/** Rough rendered width of a single line, used to size pills and badges around their label. */
export function lineWidth(label: string, fontSize: number, letterSpacing = 0, uppercase = false) {
  const perChar = uppercase ? 0.68 : 0.56;
  return label.length * fontSize * (perChar + letterSpacing);
}

/**
 * Estimated height of wrapped text, so stacks hug their content. Deliberately a little generous;
 * the renderer's auto-fit shrinks the font if the real text is taller.
 */
export function textHeight(value: string, o: { fontSize: number; width: number; lineHeight?: number; uppercase?: boolean; letterSpacing?: number; maxLines?: number }) {
  const charW = o.fontSize * ((o.uppercase ? 0.66 : 0.54) + (o.letterSpacing ?? 0));
  const perLine = Math.max(1, Math.floor(o.width / charW));
  let lines = 0;
  for (const paragraph of value.split("\n")) {
    let used = 0;
    lines += 1;
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const len = word.length;
      if (used === 0) used = len;
      else if (used + 1 + len <= perLine) used += 1 + len;
      else {
        lines += 1;
        used = len;
      }
    }
  }
  const count = Math.min(lines, o.maxLines ?? Infinity);
  return o.fontSize * ((count - 1) * (o.lineHeight ?? 1.18) + 1.15);
}

export function pill(
  at: { x: number; y: number; h: number; align?: "left" | "right" | "center"; maxW?: number },
  label: string,
  style: { fill: Fill; color: string; stroke?: string; strokeWidth?: number; slot?: string; fontWeight?: number; uppercase?: boolean; letterSpacing?: number; name?: string },
): DesignElement[] {
  if (!label.trim()) return [];
  const size = at.h * 0.42;
  const uppercase = style.uppercase ?? true;
  const letterSpacing = style.letterSpacing ?? (uppercase ? 0.14 : 0);
  const w = Math.min(at.maxW ?? Infinity, lineWidth(label, size, letterSpacing, uppercase) + at.h * 1.3);
  const x = at.align === "right" ? at.x - w : at.align === "center" ? at.x - w / 2 : at.x;
  const b = { x, y: at.y, w, h: at.h };
  return [
    rect(b, style.fill, { radius: at.h / 2, stroke: style.stroke, strokeWidth: style.strokeWidth, name: `${style.name ?? "Pill"} background` }),
    text(inset(b, at.h * 0.45, at.h * 0.12), label, {
      fontSize: size,
      fontWeight: style.fontWeight ?? 700,
      fill: style.color,
      align: "center",
      uppercase,
      letterSpacing,
      lineHeight: 1,
      slot: style.slot,
      name: style.name ?? "Pill",
    }),
  ];
}

/** The business logo when one is set, otherwise the business name set in the heading font. */
export function brandMark(kit: BrandKit, b: Box, color: string, align: "left" | "right" | "center" = "left"): DesignElement[] {
  if (kit.logoAssetId) return [image(b, "$logo", { fit: "contain", name: "Logo" })];
  const name = kit.businessName.trim() || "Your Brand";
  return [text(b, name, { fontFamily: "$heading", fontWeight: 700, fontSize: b.h * 0.62, fill: color, align, letterSpacing: -0.01, lineHeight: 1, name: "Brand name" })];
}

export function documentOf(f: Frame, background: Fill, elements: (DesignElement | DesignElement[] | false | null | undefined)[]): DesignDocument {
  const kept = elements.flat().filter((e): e is DesignElement => Boolean(e)).filter((e) => !(e.type === "text" && !e.text.trim()));
  return { version: 1, width: f.W, height: f.H, background, elements: kept };
}

/** Deterministic pseudo-random numbers, so decorations look hand-placed but never change between renders. */
export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export const decor = {
  dots(cols: number, rows: number, color: string, gap = 24, size = 2.4) {
    const circles: string[] = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) circles.push(`<circle cx="${x * gap + gap / 2}" cy="${y * gap + gap / 2}" r="${size}"/>`);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * gap}" height="${rows * gap}" viewBox="0 0 ${cols * gap} ${rows * gap}"><g fill="${color}">${circles.join("")}</g></svg>`;
  },
  rings(count: number, color: string, strokeWidth = 1.5) {
    const circles = Array.from({ length: count }, (_, i) => `<circle cx="200" cy="200" r="${200 - strokeWidth - (i * (190 / count))}"/>`);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><g fill="none" stroke="${color}" stroke-width="${strokeWidth}">${circles.join("")}</g></svg>`;
  },
  stars(count: number, color: string) {
    const star = "M12 1.5l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.6l-6.4 3.5 1.4-7.1-5.3-5 7.2-.9z";
    const paths = Array.from({ length: count }, (_, i) => `<path transform="translate(${i * 28} 0)" d="${star}"/>`);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${count * 28 - 4}" height="24" viewBox="0 0 ${count * 28 - 4} 24"><g fill="${color}">${paths.join("")}</g></svg>`;
  },
  arrow(color: string) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="48" viewBox="0 0 120 48"><path d="M4 24h104M86 6l22 18-22 18" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  },
  sparkle(color: string) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><path fill="${color}" d="M50 0c3 27 23 47 50 50-27 3-47 23-50 50-3-27-23-47-50-50C27 47 47 27 50 0z"/></svg>`;
  },
  wave(color: string) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="40" viewBox="0 0 400 40"><path d="M0 20q25-20 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round"/></svg>`;
  },
  confetti(seed: number, colors: string[], aspect = 1, count = 70) {
    const rand = seeded(seed);
    const height = Math.round(1000 / aspect);
    const bits = Array.from({ length: count }, (_, i) => {
      const x = rand() * 1000;
      const y = rand() * height;
      const color = colors[i % colors.length];
      const angle = Math.round(rand() * 180);
      if (rand() > 0.55) return `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(4 + rand() * 6).toFixed(1)}" fill="${color}"/>`;
      const w = (6 + rand() * 10).toFixed(1);
      return `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${w}" height="${(Number(w) * 2.4).toFixed(1)}" rx="2" fill="${color}" transform="rotate(${angle} ${x.toFixed(0)} ${y.toFixed(0)})"/>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${height}" viewBox="0 0 1000 ${height}">${bits.join("")}</svg>`;
  },
  quote(color: string) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="96" viewBox="0 0 120 96"><path fill="${color}" d="M0 96V58C0 24 18 4 50 0v18C33 23 26 34 26 50h24v46H0zm70 0V58c0-34 18-54 50-58v18c-17 5-24 16-24 32h24v46H70z"/></svg>`;
  },
};
