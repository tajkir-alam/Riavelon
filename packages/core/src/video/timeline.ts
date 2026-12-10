import {
  TRANSITION_SECONDS,
  type AudioClip,
  type Clip,
  type TextAnimation,
  type TextClip,
  type Track,
  type Transition,
  type VideoProject,
  type VisualClip,
  type VisualTrack,
} from "./types";

const EPSILON = 0.02;

export const clipEnd = (clip: Clip) => clip.start + clip.duration;
export const transitionLength = (clip: Clip) => Math.min(TRANSITION_SECONDS, clip.duration / 2);

export const easeOutCubic = (p: number) => 1 - (1 - p) ** 3;
export const easeInOutCubic = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
export const easeOutBack = (p: number) => 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2;
const clamp01 = (p: number) => Math.min(1, Math.max(0, p));

export type Phase = { kind: Transition; progress: number };

/** One visual clip to draw at time t. `local` may run past the clip end while it sits under an incoming transition. */
export type VisualLayer = {
  clip: VisualClip;
  local: number;
  enter?: Phase;
  exit?: Phase;
  /** Set on the outgoing clip of a cut transition so it can be pushed or covered. */
  outgoing?: Phase;
};

export function sortedClips<C extends Clip>(clips: C[]): C[] {
  return [...clips].sort((a, b) => a.start - b.start);
}

export function visualLayers(track: VisualTrack, t: number): VisualLayer[] {
  const clips = sortedClips(track.clips);
  const layers: VisualLayer[] = [];
  for (let i = 0; i < clips.length; i++) {
    const clip = clips[i];
    if (t < clip.start || t >= clipEnd(clip)) continue;
    const local = t - clip.start;
    const prev = clips[i - 1];
    const next = clips[i + 1];
    const layer: VisualLayer = { clip, local };
    const length = transitionLength(clip);

    if (clip.transitionIn !== "none" && local < length) {
      const progress = clamp01(local / length);
      layer.enter = { kind: clip.transitionIn, progress };
      if (prev && Math.abs(clipEnd(prev) - clip.start) < EPSILON) {
        layers.push({ clip: prev, local: t - prev.start, outgoing: { kind: clip.transitionIn, progress } });
      }
    }
    const remaining = clip.duration - local;
    const cutsToNext = next && Math.abs(next.start - clipEnd(clip)) < EPSILON;
    if (clip.transitionOut !== "none" && !cutsToNext && remaining < length) {
      layer.exit = { kind: clip.transitionOut, progress: clamp01(remaining / length) };
    }
    layers.push(layer);
  }
  return layers;
}

export function activeClips<C extends Clip>(clips: C[], t: number): C[] {
  return clips.filter((c) => t >= c.start && t < clipEnd(c));
}

export type TextState = { alpha: number; offsetX: number; offsetY: number; scale: number; visibleChars: number };

const TEXT_IN = 0.5;
const TEXT_OUT = 0.3;
const TYPE_RATE = 32;

/** Offsets are in multiples of the font size. */
export function textState(animation: TextAnimation, clip: Pick<TextClip, "duration" | "text">, local: number): TextState {
  const state: TextState = { alpha: 1, offsetX: 0, offsetY: 0, scale: 1, visibleChars: Number.POSITIVE_INFINITY };
  if (animation === "none") return state;

  const p = clamp01(local / Math.min(TEXT_IN, clip.duration / 2));
  const e = easeOutCubic(p);
  switch (animation) {
    case "fade":
      state.alpha = e;
      break;
    case "rise":
      state.alpha = e;
      state.offsetY = (1 - e) * 0.6;
      break;
    case "pop":
      state.alpha = clamp01(p * 2);
      state.scale = 0.6 + 0.4 * easeOutBack(p);
      break;
    case "slide":
      state.alpha = e;
      state.offsetX = -(1 - e) * 1.6;
      break;
    case "typewriter": {
      const span = Math.min(clip.text.length / TYPE_RATE, clip.duration * 0.6);
      state.visibleChars = span <= 0 ? clip.text.length : Math.floor(clip.text.length * clamp01(local / span));
      break;
    }
  }
  const remaining = clip.duration - local;
  if (remaining < TEXT_OUT) state.alpha *= clamp01(remaining / TEXT_OUT);
  return state;
}

/** Deterministic Ken Burns motion: a slow zoom with a gentle pan whose direction comes from the clip id. */
export function kenBurns(clipId: string, progress: number) {
  let hash = 0;
  for (let i = 0; i < clipId.length; i++) hash = (hash * 31 + clipId.charCodeAt(i)) | 0;
  const p = easeInOutCubic(clamp01(progress));
  const zoomIn = (hash & 1) === 0;
  const scale = zoomIn ? 1 + 0.12 * p : 1.12 - 0.12 * p;
  const dirX = hash & 2 ? 1 : -1;
  const dirY = hash & 4 ? 1 : -1;
  return { scale, panX: dirX * 0.025 * p, panY: dirY * 0.02 * p };
}

export function trackIsAudible(track: Track) {
  return track.kind !== "text" && !track.muted;
}

export type AudioSegment = {
  assetId: string;
  clipId: string;
  /** Project time the sound starts. */
  start: number;
  duration: number;
  /** Offset into the source media. */
  trimStart: number;
  volume: number;
  fadeIn: number;
  fadeOut: number;
};

/** Every sound in the final mix: audio clips plus the source audio of video clips. */
export function audioSegments(project: VideoProject): AudioSegment[] {
  const segments: AudioSegment[] = [];
  for (const track of project.tracks) {
    if (!trackIsAudible(track)) continue;
    for (const clip of track.clips as (AudioClip | VisualClip)[]) {
      if (clip.type === "audio" && clip.volume > 0) {
        segments.push({
          assetId: clip.assetId,
          clipId: clip.id,
          start: clip.start,
          duration: clip.duration,
          trimStart: clip.trimStart,
          volume: clip.volume,
          fadeIn: Math.min(clip.fadeIn, clip.duration / 2),
          fadeOut: Math.min(clip.fadeOut, clip.duration / 2),
        });
      } else if (clip.type === "video" && clip.volume > 0) {
        const edge = Math.min(0.08, clip.duration / 4);
        segments.push({
          assetId: clip.assetId,
          clipId: clip.id,
          start: clip.start,
          duration: clip.duration,
          trimStart: clip.trimStart,
          volume: clip.volume,
          fadeIn: clip.transitionIn === "none" ? edge : transitionLength(clip),
          fadeOut: clip.transitionOut === "none" ? edge : transitionLength(clip),
        });
      }
    }
  }
  return segments;
}

/** Volume multiplier of a segment at project time t (for live preview). */
export function segmentGain(segment: Pick<AudioSegment, "start" | "duration" | "volume" | "fadeIn" | "fadeOut">, t: number) {
  const local = t - segment.start;
  if (local < 0 || local > segment.duration) return 0;
  let gain = segment.volume;
  if (segment.fadeIn > 0 && local < segment.fadeIn) gain *= local / segment.fadeIn;
  const remaining = segment.duration - local;
  if (segment.fadeOut > 0 && remaining < segment.fadeOut) gain *= remaining / segment.fadeOut;
  return Math.max(0, Math.min(1, gain));
}
