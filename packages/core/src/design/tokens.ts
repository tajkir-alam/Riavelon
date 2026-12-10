import type { BrandColors, BrandFonts, BrandKit } from "../domain";
import type { DesignDocument, DesignElement, Fill, Shadow } from "./types";

const COLOR_TOKEN = /\$(primary|secondary|accent|dark|light)(?:@(\d*\.?\d+))?/g;

export function brandKitFrom(source: { colors: BrandColors; fonts: BrandFonts; logoAssetId: string | null; businessName: string }): BrandKit {
  return { colors: source.colors, fonts: source.fonts, logoAssetId: source.logoAssetId, businessName: source.businessName };
}

export function isColorToken(value: string) {
  return /^\$(primary|secondary|accent|dark|light)(@(\d*\.?\d+))?$/.test(value);
}

export function hexToRgba(hex: string, alpha: number) {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? [...clean].map((c) => c + c).join("") : clean.slice(0, 6);
  const n = Number.parseInt(full, 16);
  if (Number.isNaN(n)) return hex;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.max(0, Math.min(1, alpha))})`;
}

/** "$primary" → "#7C5CFF", "$dark@0.5" → "rgba(11, 11, 20, 0.5)". Plain colors pass through. */
export function resolveColor(value: string, colors: BrandColors): string {
  return value.replace(COLOR_TOKEN, (_, name: keyof BrandColors, alpha?: string) => {
    const hex = colors[name];
    return alpha === undefined ? hex : hexToRgba(hex, Number(alpha));
  });
}

export function resolveFont(value: string, fonts: BrandFonts) {
  if (value === "$heading") return fonts.heading;
  if (value === "$body") return fonts.body;
  return value;
}

export function resolveFill(fill: Fill, colors: BrandColors): Fill {
  if (typeof fill === "string") return resolveColor(fill, colors);
  return { ...fill, stops: fill.stops.map((s) => ({ ...s, color: resolveColor(s.color, colors) })) };
}

function resolveShadow(shadow: Shadow | undefined, colors: BrandColors) {
  return shadow && { ...shadow, color: resolveColor(shadow.color, colors) };
}

export function resolveElementTokens(el: DesignElement, kit: BrandKit): DesignElement {
  const { colors, fonts } = kit;
  switch (el.type) {
    case "text":
      return {
        ...el,
        fill: resolveColor(el.fill, colors),
        fontFamily: resolveFont(el.fontFamily, fonts),
        stroke: el.stroke && resolveColor(el.stroke, colors),
        shadow: resolveShadow(el.shadow, colors),
      };
    case "rect":
    case "ellipse":
      return { ...el, fill: resolveFill(el.fill, colors), stroke: el.stroke && resolveColor(el.stroke, colors), shadow: resolveShadow(el.shadow, colors) };
    case "image":
      return {
        ...el,
        assetId: el.assetId === "$logo" ? (kit.logoAssetId ?? undefined) : el.assetId,
        stroke: el.stroke && resolveColor(el.stroke, colors),
        shadow: resolveShadow(el.shadow, colors),
      };
    case "svg":
      return { ...el, markup: resolveColor(el.markup, colors) };
  }
}

/** Replaces every brand token with concrete values from the kit. The input is not mutated. */
export function resolveDesignTokens(doc: DesignDocument, kit: BrandKit): DesignDocument {
  return { ...doc, background: resolveFill(doc.background, kit.colors), elements: doc.elements.map((el) => resolveElementTokens(el, kit)) };
}

/** Distinct font families (with weights) a resolved document needs before it can be drawn. */
export function documentFonts(doc: DesignDocument) {
  const faces = new Map<string, { family: string; weight: number; italic: boolean }>();
  for (const el of doc.elements) {
    if (el.type !== "text") continue;
    const key = `${el.fontFamily}:${el.fontWeight}:${el.italic ? 1 : 0}`;
    faces.set(key, { family: el.fontFamily, weight: el.fontWeight, italic: Boolean(el.italic) });
  }
  return [...faces.values()];
}
