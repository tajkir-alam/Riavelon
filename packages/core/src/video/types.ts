import { newId } from "../id";
import type { StoryboardInput } from "./storyboard";

/**
 * Timeline model. All times are seconds on the project timeline.
 * Positions and sizes are fractions of the frame (0..1) so projects survive aspect changes;
 * font sizes are fractions of the frame's shorter side.
 */

export const TRANSITIONS = ["none", "fade", "slide", "zoom", "wipe"] as const;
export type Transition = (typeof TRANSITIONS)[number];

export const TEXT_ANIMATIONS = ["none", "fade", "rise", "pop", "slide", "typewriter"] as const;
export type TextAnimation = (typeof TEXT_ANIMATIONS)[number];

export const TRANSITION_SECONDS = 0.5;

/** Frame-relative rectangle; when absent a visual clip fills the frame. */
export type Box = { x: number; y: number; width: number; height: number };

type ClipBase = {
  id: string;
  start: number;
  duration: number;
};

export type MediaClip = ClipBase & {
  type: "video" | "image";
  assetId: string;
  trimStart: number;
  fit: "cover" | "contain";
  volume: number;
  kenBurns: boolean;
  transitionIn: Transition;
  transitionOut: Transition;
  box?: Box;
};

export type ColorClip = ClipBase & {
  type: "color";
  color: string;
  /** When set, a top-to-bottom gradient from `color` to `color2`. */
  color2?: string;
  transitionIn: Transition;
  transitionOut: Transition;
};

export type TextStyle = {
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  color: string;
  background?: string;
  align: "left" | "center" | "right";
  /** Left edge of the text box. */
  x: number;
  /** Vertical centre of the text block. */
  y: number;
  width: number;
  uppercase?: boolean;
  lineHeight?: number;
  /** Tracking in em. */
  letterSpacing?: number;
  shadow?: boolean;
};

export type TextClip = ClipBase & {
  type: "text";
  text: string;
  style: TextStyle;
  animation: TextAnimation;
};

export type AudioClip = ClipBase & {
  type: "audio";
  assetId: string;
  trimStart: number;
  volume: number;
  fadeIn: number;
  fadeOut: number;
};

export type VisualClip = MediaClip | ColorClip;
export type Clip = VisualClip | TextClip | AudioClip;

export type VisualTrack = { id: string; kind: "visual"; name: string; muted?: boolean; hidden?: boolean; clips: VisualClip[] };
export type TextTrack = { id: string; kind: "text"; name: string; hidden?: boolean; clips: TextClip[] };
export type AudioTrack = { id: string; kind: "audio"; name: string; muted?: boolean; clips: AudioClip[] };
export type Track = VisualTrack | TextTrack | AudioTrack;
export type TrackKind = Track["kind"];

/** Tracks draw in array order: the first visual track is the bottom layer. */
export type VideoProject = {
  version: 1;
  width: number;
  height: number;
  fps: number;
  background: string;
  tracks: Track[];
  /** The storyboard Riavelon built this from, so it can rebuild or revise it. */
  source?: StoryboardInput;
};

export type VideoAspectId = "9:16" | "1:1" | "4:5" | "16:9";
export type VideoAspect = { id: VideoAspectId; label: string; width: number; height: number; hint: string };

export const VIDEO_ASPECTS: VideoAspect[] = [
  { id: "9:16", label: "Vertical 9:16", width: 1080, height: 1920, hint: "Reels, TikTok, Shorts" },
  { id: "1:1", label: "Square 1:1", width: 1080, height: 1080, hint: "Feed posts" },
  { id: "4:5", label: "Portrait 4:5", width: 1080, height: 1350, hint: "Instagram feed" },
  { id: "16:9", label: "Landscape 16:9", width: 1920, height: 1080, hint: "YouTube, LinkedIn, X" },
];

export const VIDEO_FPS = 30;
export const MAX_VIDEO_SECONDS = 180;

export function aspectOf(project: Pick<VideoProject, "width" | "height">): VideoAspect {
  return VIDEO_ASPECTS.find((a) => a.width === project.width && a.height === project.height) ?? VIDEO_ASPECTS[0];
}

export function projectDuration(project: VideoProject): number {
  let end = 0;
  for (const track of project.tracks) {
    for (const clip of track.clips) end = Math.max(end, clip.start + clip.duration);
  }
  return Math.round(end * 1000) / 1000;
}

/** Asset ids referenced by the project, for preloading and access checks. */
export function projectAssetIds(project: VideoProject): string[] {
  const ids = new Set<string>();
  for (const track of project.tracks) {
    for (const clip of track.clips) if ("assetId" in clip) ids.add(clip.assetId);
  }
  return [...ids];
}

export function newBlankProject(aspectId: string, background = "#0B0B14"): VideoProject {
  const aspect = VIDEO_ASPECTS.find((a) => a.id === aspectId) ?? VIDEO_ASPECTS[0];
  const track = (kind: TrackKind, name: string) => ({ id: newId("trk"), kind, name, clips: [] }) as Track;
  return {
    version: 1,
    width: aspect.width,
    height: aspect.height,
    fps: VIDEO_FPS,
    background,
    tracks: [track("visual", "Scenes"), track("visual", "Overlays"), track("text", "Titles"), track("audio", "Music")],
  };
}
