/**
 * Library-agnostic design model. Geometry is the unrotated box (x, y = top-left) rotated
 * around its centre. Colors may be brand tokens ($primary, $secondary, $accent, $dark,
 * $light), optionally with alpha ("$primary@0.4"); font families may be $heading / $body;
 * an image assetId may be $logo. Tokens resolve against the brand kit at render time.
 */

export type GradientStop = { offset: number; color: string };

/** angle in degrees: 0 = left → right, 90 = top → bottom. */
export type Gradient = {
  type: "linear" | "radial";
  angle: number;
  stops: GradientStop[];
};

export type Fill = string | Gradient;

export type Shadow = { color: string; blur: number; x: number; y: number };

type ElementBase = {
  id: string;
  name?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  locked?: boolean;
  hidden?: boolean;
  /** Template slot this element shows, so content can be refilled without losing manual edits. */
  slot?: string;
};

export type TextElement = ElementBase & {
  type: "text";
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  italic?: boolean;
  fill: string;
  align: "left" | "center" | "right";
  lineHeight: number;
  /** em units: 0.05 = 5% of the font size. */
  letterSpacing: number;
  uppercase?: boolean;
  underline?: boolean;
  stroke?: string;
  strokeWidth?: number;
  /** Shrinks the font until the text fits its box. */
  autoFit?: boolean;
  /** Where the text sits inside its box when it is shorter than the box. Defaults to "middle". */
  verticalAlign?: "top" | "middle" | "bottom";
  shadow?: Shadow;
};

export type ShapeElement = ElementBase & {
  type: "rect" | "ellipse";
  fill: Fill;
  stroke?: string;
  strokeWidth?: number;
  radius?: number;
  shadow?: Shadow;
};

export type ImageElement = ElementBase & {
  type: "image";
  assetId?: string;
  src?: string;
  fit: "cover" | "contain";
  radius?: number;
  stroke?: string;
  strokeWidth?: number;
  shadow?: Shadow;
};

export type SvgElement = ElementBase & {
  type: "svg";
  markup: string;
};

export type DesignElement = TextElement | ShapeElement | ImageElement | SvgElement;
export type DesignElementType = DesignElement["type"];

export type DesignSource = { templateId: string; preset: string; slots: Record<string, string> };

export type DesignDocument = {
  version: 1;
  width: number;
  height: number;
  background: Fill;
  elements: DesignElement[];
  /** Present when built from a template, so the design can be rebuilt with new slot values. */
  source?: DesignSource;
};

export type DesignPreset = {
  id: string;
  label: string;
  group: "Social" | "Story & Reel" | "Banner" | "Print";
  width: number;
  height: number;
};

export const DESIGN_PRESETS: DesignPreset[] = [
  { id: "ig-square", label: "Instagram Post", group: "Social", width: 1080, height: 1080 },
  { id: "ig-portrait", label: "Instagram Portrait", group: "Social", width: 1080, height: 1350 },
  { id: "x-post", label: "X / Twitter Post", group: "Social", width: 1600, height: 900 },
  { id: "linkedin-post", label: "LinkedIn Post", group: "Social", width: 1200, height: 627 },
  { id: "facebook-post", label: "Facebook Post", group: "Social", width: 1200, height: 1200 },
  { id: "pinterest-pin", label: "Pinterest Pin", group: "Social", width: 1000, height: 1500 },
  { id: "story", label: "Story / Reel Cover", group: "Story & Reel", width: 1080, height: 1920 },
  { id: "yt-thumbnail", label: "YouTube Thumbnail", group: "Banner", width: 1280, height: 720 },
  { id: "fb-cover", label: "Facebook Cover", group: "Banner", width: 1640, height: 624 },
  { id: "linkedin-banner", label: "LinkedIn Banner", group: "Banner", width: 1584, height: 396 },
  { id: "a4-poster", label: "A4 Poster", group: "Print", width: 1240, height: 1754 },
  { id: "flyer", label: "Flyer (US Letter)", group: "Print", width: 1275, height: 1650 },
];

export function getPreset(id: string) {
  return DESIGN_PRESETS.find((p) => p.id === id);
}

export const FONT_FAMILIES = [
  "Inter",
  "Space Grotesk",
  "Poppins",
  "Montserrat",
  "Manrope",
  "Outfit",
  "Sora",
  "Syne",
  "Unbounded",
  "Raleway",
  "Oswald",
  "Bebas Neue",
  "Anton",
  "Archivo Black",
  "Playfair Display",
  "DM Serif Display",
  "Lora",
  "Caveat",
  "Pacifico",
  "JetBrains Mono",
] as const;

export const COLOR_TOKENS = ["$primary", "$secondary", "$accent", "$dark", "$light"] as const;
export const FONT_TOKENS = ["$heading", "$body"] as const;
export type ColorToken = (typeof COLOR_TOKENS)[number];
export type FontToken = (typeof FONT_TOKENS)[number];
