import { resolveColor } from "../design/tokens";
import type { BrandKit } from "../domain";
import { newId } from "../id";
import {
  VIDEO_ASPECTS,
  VIDEO_FPS,
  type AudioClip,
  type Box,
  type TextAnimation,
  type TextClip,
  type TextStyle,
  type Transition,
  type VideoAspectId,
  type VideoProject,
  type VisualClip,
} from "./types";

export type StoryboardScene = {
  /** `still` shows an image whole and without the slow zoom (designed graphics). */
  media?: { assetId: string; kind: "image" | "video"; trimStart?: number; still?: boolean };
  /** Hex colour for scenes without media; defaults to the brand primary. */
  background?: string;
  headline?: string;
  subtext?: string;
  /** Small on-screen caption at the bottom (for sound-off viewing). */
  caption?: string;
  duration: number;
};

export const STORYBOARD_STYLES = ["bold", "minimal", "elegant", "cinematic", "energetic"] as const;
export type StoryboardStyle = (typeof STORYBOARD_STYLES)[number];

export type StoryboardCard = { headline?: string; subtext?: string };

export type StoryboardInput = {
  aspect: VideoAspectId;
  style: StoryboardStyle;
  scenes: StoryboardScene[];
  musicAssetId?: string;
  /** 0..1, defaults to 0.7. */
  musicVolume?: number;
  /** A short brand card before the first scene. */
  intro?: StoryboardCard;
  /** Brand sign-off card; on by default, `false` to leave it out. */
  outro?: StoryboardCard | false;
};

export const STYLE_LABELS: Record<StoryboardStyle, { label: string; description: string }> = {
  bold: { label: "Bold", description: "Big uppercase headlines, punchy slides" },
  minimal: { label: "Minimal", description: "Clean type, calm fades, lots of air" },
  elegant: { label: "Elegant", description: "Serif headlines, slow rises, refined" },
  cinematic: { label: "Cinematic", description: "Wide tracking, letterbox mood, slow zooms" },
  energetic: { label: "Energetic", description: "Fast cuts, pops and wipes, high contrast" },
};

type Look = {
  headingFont: (kit: BrandKit) => string;
  bodyFont: (kit: BrandKit) => string;
  headlineSize: number;
  headlineWeight: number;
  subtextSize: number;
  uppercase: boolean;
  letterSpacing: number;
  align: TextStyle["align"];
  transitions: Transition[];
  headlineAnimation: TextAnimation;
  subtextAnimation: TextAnimation;
  kenBurns: boolean;
  scrim: number;
  highlightHeadline: boolean;
};

const LOOKS: Record<StoryboardStyle, Look> = {
  bold: {
    headingFont: (k) => k.fonts.heading,
    bodyFont: (k) => k.fonts.body,
    headlineSize: 0.1,
    headlineWeight: 800,
    subtextSize: 0.044,
    uppercase: true,
    letterSpacing: 0,
    align: "center",
    transitions: ["slide"],
    headlineAnimation: "pop",
    subtextAnimation: "rise",
    kenBurns: true,
    scrim: 0.72,
    highlightHeadline: false,
  },
  minimal: {
    headingFont: (k) => k.fonts.body,
    bodyFont: (k) => k.fonts.body,
    headlineSize: 0.075,
    headlineWeight: 600,
    subtextSize: 0.04,
    uppercase: false,
    letterSpacing: -0.01,
    align: "left",
    transitions: ["fade"],
    headlineAnimation: "fade",
    subtextAnimation: "fade",
    kenBurns: false,
    scrim: 0.55,
    highlightHeadline: false,
  },
  elegant: {
    headingFont: () => "Playfair Display",
    bodyFont: (k) => k.fonts.body,
    headlineSize: 0.085,
    headlineWeight: 600,
    subtextSize: 0.04,
    uppercase: false,
    letterSpacing: 0,
    align: "center",
    transitions: ["fade"],
    headlineAnimation: "rise",
    subtextAnimation: "fade",
    kenBurns: true,
    scrim: 0.6,
    highlightHeadline: false,
  },
  cinematic: {
    headingFont: (k) => k.fonts.heading,
    bodyFont: (k) => k.fonts.body,
    headlineSize: 0.066,
    headlineWeight: 600,
    subtextSize: 0.036,
    uppercase: true,
    letterSpacing: 0.16,
    align: "center",
    transitions: ["fade", "zoom"],
    headlineAnimation: "fade",
    subtextAnimation: "fade",
    kenBurns: true,
    scrim: 0.68,
    highlightHeadline: false,
  },
  energetic: {
    headingFont: (k) => k.fonts.heading,
    bodyFont: (k) => k.fonts.body,
    headlineSize: 0.105,
    headlineWeight: 800,
    subtextSize: 0.046,
    uppercase: true,
    letterSpacing: -0.01,
    align: "center",
    transitions: ["zoom", "wipe", "slide"],
    headlineAnimation: "pop",
    subtextAnimation: "slide",
    kenBurns: true,
    scrim: 0.66,
    highlightHeadline: true,
  },
};

export const INTRO_SECONDS = 2.2;
export const OUTRO_SECONDS = 3;
const clampDuration = (d: number) => Math.min(30, Math.max(1, Number.isFinite(d) ? d : 4));
const round = (n: number) => Math.round(n * 1000) / 1000;

export function buildStoryboard(input: StoryboardInput, kit: BrandKit): VideoProject {
  const aspect = VIDEO_ASPECTS.find((a) => a.id === input.aspect) ?? VIDEO_ASPECTS[0];
  const look = LOOKS[input.style] ?? LOOKS.bold;
  const layout = layoutFor(aspect.width, aspect.height, look);
  const { colors } = kit;

  const scenes: VisualClip[] = [];
  const overlays: VisualClip[] = [];
  const titles: TextClip[] = [];
  const captions: TextClip[] = [];
  let cursor = 0;
  let cut = 0;

  const nextTransition = (): Transition => (cut++ === 0 ? "none" : look.transitions[(cut - 2) % look.transitions.length]);

  const text = (start: number, duration: number, value: string, style: TextStyle, animation: TextAnimation): TextClip => ({
    id: newId("clip"),
    type: "text",
    start: round(start),
    duration: round(duration),
    text: value,
    style,
    animation,
  });

  const brandCard = (card: StoryboardCard, duration: number, kind: "intro" | "outro") => {
    const headline = card.headline?.trim() || kit.businessName.trim();
    if (!headline && !card.subtext?.trim() && !kit.logoAssetId) return;
    const start = cursor;
    const bg = kind === "intro" ? colors.primary : colors.dark;
    scenes.push({
      id: newId("clip"),
      type: "color",
      start: round(start),
      duration: duration,
      color: bg,
      color2: kind === "intro" ? colors.dark : colors.primary,
      transitionIn: nextTransition(),
      transitionOut: "fade",
    });
    const ink = readableOn(bg, colors);
    if (kit.logoAssetId) {
      overlays.push({
        id: newId("clip"),
        type: "image",
        assetId: kit.logoAssetId,
        start: round(start + 0.15),
        duration: round(duration - 0.35),
        trimStart: 0,
        fit: "contain",
        volume: 0,
        kenBurns: false,
        transitionIn: "zoom",
        transitionOut: "fade",
        box: layout.logo,
      });
    }
    if (headline) {
      titles.push(text(start + 0.35, duration - 0.35, headline, { ...layout.cardHeadline, fontFamily: look.headingFont(kit), color: ink }, look.headlineAnimation === "none" ? "fade" : look.headlineAnimation));
    }
    if (card.subtext?.trim()) {
      captions.push(text(start + 0.65, duration - 0.65, card.subtext.trim(), { ...layout.cardSubtext, fontFamily: look.bodyFont(kit), color: ink }, "fade"));
    }
    cursor = round(start + duration);
  };

  if (input.intro) brandCard(input.intro, INTRO_SECONDS, "intro");

  for (const scene of input.scenes) {
    const duration = clampDuration(scene.duration);
    const start = cursor;
    const transitionIn = nextTransition();

    if (scene.media) {
      scenes.push({
        id: newId("clip"),
        type: scene.media.kind,
        assetId: scene.media.assetId,
        start: round(start),
        duration: duration,
        trimStart: Math.max(0, scene.media.trimStart ?? 0),
        fit: "cover",
        volume: scene.media.kind === "video" && !input.musicAssetId ? 0.8 : 0,
        kenBurns: look.kenBurns && scene.media.kind === "image" && !scene.media.still,
        transitionIn,
        transitionOut: "fade",
      });
    } else {
      const bg = sceneBackground(scene, colors);
      scenes.push({ id: newId("clip"), type: "color", start: round(start), duration, color: bg, color2: shade(bg, -0.35), transitionIn, transitionOut: "fade" });
    }

    const hasWords = Boolean(scene.headline?.trim() || scene.subtext?.trim());
    if (scene.media && hasWords) {
      const previous = overlays.at(-1);
      const continuesScrim = previous?.type === "color" && Math.abs(previous.start + previous.duration - start) < 0.001;
      overlays.push({ id: newId("clip"), type: "color", start: round(start), duration, color: "rgba(0,0,0,0)", color2: `rgba(0,0,0,${look.scrim})`, transitionIn: continuesScrim ? "none" : "fade", transitionOut: "fade" });
    }

    const ink = scene.media ? "#FFFFFF" : readableOn(sceneBackground(scene, colors), colors);
    const lead = transitionIn === "none" ? 0.15 : 0.35;
    if (scene.headline?.trim()) {
      titles.push(
        text(
          start + lead,
          duration - lead - 0.05,
          scene.headline.trim(),
          {
            ...layout.headline,
            fontFamily: look.headingFont(kit),
            color: look.highlightHeadline && scene.media ? colors.light : ink,
            background: look.highlightHeadline && scene.media ? colors.primary : undefined,
            shadow: Boolean(scene.media) && !look.highlightHeadline,
          },
          look.headlineAnimation,
        ),
      );
    }
    if (scene.subtext?.trim()) {
      captions.push(
        text(start + lead + 0.3, duration - lead - 0.35, scene.subtext.trim(), { ...layout.subtext, fontFamily: look.bodyFont(kit), color: ink, shadow: Boolean(scene.media) }, look.subtextAnimation),
      );
    }
    if (scene.caption?.trim()) {
      captions.push(
        text(start + 0.1, duration - 0.15, scene.caption.trim(), { ...layout.caption, fontFamily: look.bodyFont(kit), color: "#FFFFFF", background: "rgba(0,0,0,0.6)" }, "none"),
      );
    }
    cursor = round(start + duration);
  }

  if (input.outro !== false) brandCard(input.outro ?? {}, OUTRO_SECONDS, "outro");

  const total = cursor;
  const music: AudioClip[] = input.musicAssetId
    ? [
        {
          id: newId("clip"),
          type: "audio",
          assetId: input.musicAssetId,
          start: 0,
          duration: total,
          trimStart: 0,
          volume: Math.min(1, Math.max(0, input.musicVolume ?? 0.7)),
          fadeIn: 0.6,
          fadeOut: Math.min(2, total / 4),
        },
      ]
    : [];

  return {
    version: 1,
    width: aspect.width,
    height: aspect.height,
    fps: VIDEO_FPS,
    background: colors.dark,
    tracks: [
      { id: newId("trk"), kind: "visual", name: "Scenes", clips: scenes },
      { id: newId("trk"), kind: "visual", name: "Overlays", clips: overlays },
      { id: newId("trk"), kind: "text", name: "Titles", clips: titles },
      { id: newId("trk"), kind: "text", name: "Captions", clips: captions },
      { id: newId("trk"), kind: "audio", name: "Music", clips: music },
    ],
    source: input,
  };
}

function layoutFor(width: number, height: number, look: Look) {
  const portrait = height > width * 1.2;
  const landscape = width > height;
  const margin = landscape ? 0.1 : 0.08;
  const boxWidth = 1 - margin * 2;
  const x = margin;
  const base = (size: number, weight: number, y: number, extra: Partial<TextStyle> = {}): TextStyle => ({
    fontFamily: "Inter",
    fontSize: size,
    fontWeight: weight,
    color: "#FFFFFF",
    align: look.align,
    x,
    y,
    width: boxWidth,
    uppercase: look.uppercase,
    letterSpacing: look.letterSpacing,
    lineHeight: 1.08,
    ...extra,
  });
  const headlineY = portrait ? 0.66 : landscape ? 0.62 : 0.64;
  const logoPx = (portrait ? 0.34 : 0.24) * Math.min(width, height);
  const logo: Box = { x: 0.5 - logoPx / width / 2, y: portrait ? 0.28 : 0.2, width: logoPx / width, height: logoPx / height };
  return {
    headline: base(look.headlineSize, look.headlineWeight, headlineY),
    subtext: base(look.subtextSize, 500, headlineY + (portrait ? 0.12 : 0.17), { uppercase: false, letterSpacing: 0, lineHeight: 1.3 }),
    caption: base(0.034, 600, portrait ? 0.9 : 0.88, { align: "center", uppercase: false, letterSpacing: 0, lineHeight: 1.25 }),
    cardHeadline: base(look.headlineSize * 0.85, look.headlineWeight, portrait ? 0.58 : 0.62, { align: "center" }),
    cardSubtext: base(look.subtextSize, 500, portrait ? 0.67 : 0.76, { align: "center", uppercase: false, letterSpacing: 0.02, lineHeight: 1.3 }),
    logo,
  };
}

function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const v = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}

function luminance(hex: string) {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function sceneBackground(scene: StoryboardScene, colors: BrandKit["colors"]) {
  return scene.background ? resolveColor(scene.background, colors) : colors.primary;
}

export function readableOn(background: string, colors: { dark: string; light: string }) {
  return luminance(background) > 0.4 ? colors.dark : colors.light;
}

export function shade(hex: string, amount: number) {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  const mix = amount < 0 ? 0 : 255;
  const t = Math.abs(amount);
  return `#${rgb.map((c) => Math.round(c + (mix - c) * t).toString(16).padStart(2, "0")).join("")}`;
}
