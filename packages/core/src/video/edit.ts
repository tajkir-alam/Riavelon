import { newId } from "../id";
import type { AudioClip, Clip, MediaClip, TextClip, TextStyle, Track, TrackKind, VideoProject, VisualClip } from "./types";

/** Immutable editing operations shared by the editor UI and Riavelon's tools. */

export const MIN_CLIP_SECONDS = 0.2;
const round = (n: number) => Math.round(n * 1000) / 1000;

export type ClipLocation = { track: Track; trackIndex: number; clip: Clip };

export function findClip(project: VideoProject, clipId: string): ClipLocation | null {
  for (let trackIndex = 0; trackIndex < project.tracks.length; trackIndex++) {
    const track = project.tracks[trackIndex];
    const clip = (track.clips as Clip[]).find((c) => c.id === clipId);
    if (clip) return { track, trackIndex, clip };
  }
  return null;
}

export function trackKindFor(clip: Clip): TrackKind {
  return clip.type === "text" ? "text" : clip.type === "audio" ? "audio" : "visual";
}

function mapTracks(project: VideoProject, fn: (track: Track) => Track): VideoProject {
  return { ...project, tracks: project.tracks.map(fn) };
}

function withClips(track: Track, clips: Clip[]): Track {
  return { ...track, clips: [...clips].sort((a, b) => a.start - b.start) } as Track;
}

export function updateClip<C extends Clip>(project: VideoProject, clipId: string, patch: Partial<C>): VideoProject {
  return mapTracks(project, (track) =>
    (track.clips as Clip[]).some((c) => c.id === clipId) ? withClips(track, (track.clips as Clip[]).map((c) => (c.id === clipId ? ({ ...c, ...patch } as Clip) : c))) : track,
  );
}

export function removeClip(project: VideoProject, clipId: string): VideoProject {
  return mapTracks(project, (track) => withClips(track, (track.clips as Clip[]).filter((c) => c.id !== clipId)));
}

/** The free start nearest to `desired` where a clip of `duration` fits on the track without overlapping. */
export function freeSlot(track: Track, duration: number, desired: number, ignoreId?: string): number {
  const others = (track.clips as Clip[]).filter((c) => c.id !== ignoreId).sort((a, b) => a.start - b.start);
  const gaps: [number, number][] = [];
  let cursor = 0;
  for (const clip of others) {
    if (clip.start - cursor >= duration - 1e-6) gaps.push([cursor, clip.start]);
    cursor = Math.max(cursor, clip.start + clip.duration);
  }
  gaps.push([cursor, Number.POSITIVE_INFINITY]);
  let best = cursor;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const [from, to] of gaps) {
    const start = Math.min(Math.max(desired, from), to - duration);
    const distance = Math.abs(start - desired);
    if (distance < bestDistance) {
      best = start;
      bestDistance = distance;
    }
  }
  return round(Math.max(0, best));
}

export function moveClip(project: VideoProject, clipId: string, desiredStart: number, targetTrackId?: string): VideoProject {
  const found = findClip(project, clipId);
  if (!found) return project;
  const target = project.tracks.find((t) => t.id === (targetTrackId ?? found.track.id));
  const track = target && target.kind === found.track.kind ? target : found.track;
  const start = freeSlot(track, found.clip.duration, Math.max(0, desiredStart), clipId);
  const moved = { ...found.clip, start } as Clip;
  return mapTracks(project, (t) => {
    const without = (t.clips as Clip[]).filter((c) => c.id !== clipId);
    return t.id === track.id ? withClips(t, [...without, moved]) : without.length === t.clips.length ? t : withClips(t, without);
  });
}

function neighbours(track: Track, clip: Clip) {
  const others = (track.clips as Clip[]).filter((c) => c.id !== clip.id);
  const before = Math.max(0, ...others.filter((c) => c.start + c.duration <= clip.start + 1e-6).map((c) => c.start + c.duration));
  const after = Math.min(Number.POSITIVE_INFINITY, ...others.filter((c) => c.start >= clip.start + clip.duration - 1e-6).map((c) => c.start));
  return { before, after };
}

const hasSource = (clip: Clip): clip is MediaClip | AudioClip => clip.type === "video" || clip.type === "audio";

/**
 * Moves one edge of a clip to `time`, keeping media in sync and never overlapping neighbours.
 * `sourceDuration` (seconds of media available) limits how far a video or audio clip can extend.
 */
export function trimClip(project: VideoProject, clipId: string, edge: "start" | "end", time: number, sourceDuration?: number | null): VideoProject {
  const found = findClip(project, clipId);
  if (!found) return project;
  const { clip, track } = found;
  const { before, after } = neighbours(track, clip);
  const end = clip.start + clip.duration;

  if (edge === "start") {
    let start = Math.min(Math.max(time, before), end - MIN_CLIP_SECONDS);
    if (hasSource(clip)) start = Math.max(start, clip.start - clip.trimStart);
    start = round(start);
    const patch: Partial<MediaClip | AudioClip> = { start, duration: round(end - start) };
    if (hasSource(clip)) patch.trimStart = round(Math.max(0, clip.trimStart + (start - clip.start)));
    return updateClip(project, clipId, patch);
  }

  let newEnd = Math.max(Math.min(time, after), clip.start + MIN_CLIP_SECONDS);
  if (hasSource(clip) && sourceDuration && sourceDuration > 0) newEnd = Math.min(newEnd, clip.start + (sourceDuration - clip.trimStart));
  return updateClip(project, clipId, { duration: round(Math.max(MIN_CLIP_SECONDS, newEnd - clip.start)) });
}

export function splitClip(project: VideoProject, clipId: string, time: number): { project: VideoProject; rightId: string | null } {
  const found = findClip(project, clipId);
  if (!found) return { project, rightId: null };
  const { clip } = found;
  const offset = round(time - clip.start);
  if (offset < MIN_CLIP_SECONDS || clip.duration - offset < MIN_CLIP_SECONDS) return { project, rightId: null };

  const left = { ...clip, duration: offset } as Clip;
  const right = { ...clip, id: newId("clip"), start: round(time), duration: round(clip.duration - offset) } as Clip;
  if (left.type !== "text" && left.type !== "audio") (left as VisualClip).transitionOut = "none";
  if (right.type !== "text" && right.type !== "audio") (right as VisualClip).transitionIn = "none";
  if (right.type === "video" || right.type === "audio") right.trimStart = round(right.trimStart + offset);
  if (left.type === "audio" && right.type === "audio") {
    left.fadeOut = 0;
    right.fadeIn = 0;
  }
  if (right.type === "text" && right.animation !== "typewriter") right.animation = "none";

  const next = mapTracks(project, (t) =>
    t.id === found.track.id ? withClips(t, [...(t.clips as Clip[]).filter((c) => c.id !== clipId), left, right]) : t,
  );
  return { project: next, rightId: right.id };
}

export function duplicateClip(project: VideoProject, clipId: string): { project: VideoProject; copyId: string | null } {
  const found = findClip(project, clipId);
  if (!found) return { project, copyId: null };
  const copy = { ...structuredClone(found.clip), id: newId("clip") } as Clip;
  copy.start = freeSlot(found.track, copy.duration, found.clip.start + found.clip.duration);
  return { project: mapTracks(project, (t) => (t.id === found.track.id ? withClips(t, [...(t.clips as Clip[]), copy]) : t)), copyId: copy.id };
}

export function addTrack(project: VideoProject, kind: TrackKind, name?: string): { project: VideoProject; trackId: string } {
  const count = project.tracks.filter((t) => t.kind === kind).length;
  const label = name ?? `${kind === "visual" ? "Video" : kind === "text" ? "Text" : "Audio"} ${count + 1}`;
  const track = { id: newId("trk"), kind, name: label, clips: [] } as Track;
  const lastOfKind = project.tracks.map((t) => t.kind).lastIndexOf(kind);
  const tracks = [...project.tracks];
  if (lastOfKind >= 0) tracks.splice(lastOfKind + 1, 0, track);
  else if (kind === "audio") tracks.push(track);
  else {
    const firstAudio = tracks.findIndex((t) => t.kind === "audio");
    tracks.splice(kind === "visual" ? 0 : firstAudio >= 0 ? firstAudio : tracks.length, 0, track);
  }
  return { project: { ...project, tracks }, trackId: track.id };
}

export function updateTrack(project: VideoProject, trackId: string, patch: Partial<Pick<Track, "name">> & { muted?: boolean; hidden?: boolean }): VideoProject {
  return mapTracks(project, (t) => (t.id === trackId ? ({ ...t, ...patch } as Track) : t));
}

export function removeTrack(project: VideoProject, trackId: string): VideoProject {
  return { ...project, tracks: project.tracks.filter((t) => t.id !== trackId) };
}

/** Places a clip on the given track (or the first track of its kind, created if missing) at the nearest free time. */
export function insertClip(project: VideoProject, clip: Clip, at: number, trackId?: string): VideoProject {
  const kind = trackKindFor(clip);
  let next = project;
  let track = next.tracks.find((t) => t.id === trackId && t.kind === kind) ?? next.tracks.find((t) => t.kind === kind);
  if (!track) {
    const added = addTrack(next, kind);
    next = added.project;
    track = next.tracks.find((t) => t.id === added.trackId)!;
  }
  const placed = { ...clip, start: freeSlot(track, clip.duration, at) } as Clip;
  const targetId = track.id;
  return mapTracks(next, (t) => (t.id === targetId ? withClips(t, [...(t.clips as Clip[]), placed]) : t));
}

export type MediaSource = { id: string; kind: "image" | "video" | "audio"; duration?: number | null };

export function clipFromAsset(asset: MediaSource, projectLength: number): VisualClip | AudioClip {
  const id = newId("clip");
  if (asset.kind === "audio") {
    const duration = round(Math.min(asset.duration ?? 30, Math.max(projectLength, 5)));
    return { id, type: "audio", assetId: asset.id, start: 0, duration, trimStart: 0, volume: 0.8, fadeIn: 0.3, fadeOut: Math.min(1.5, duration / 4) };
  }
  const duration = asset.kind === "video" ? round(Math.min(asset.duration ?? 6, 20)) : 4;
  return {
    id,
    type: asset.kind,
    assetId: asset.id,
    start: 0,
    duration,
    trimStart: 0,
    fit: "cover",
    volume: asset.kind === "video" ? 1 : 0,
    kenBurns: asset.kind === "image",
    transitionIn: "fade",
    transitionOut: "fade",
  };
}

export const DEFAULT_TEXT_STYLE: TextStyle = {
  fontFamily: "Inter",
  fontSize: 0.07,
  fontWeight: 700,
  color: "#FFFFFF",
  align: "center",
  x: 0.08,
  y: 0.5,
  width: 0.84,
  lineHeight: 1.15,
  shadow: true,
};

export function newTextClip(text = "Your headline", style: Partial<TextStyle> = {}): TextClip {
  return { id: newId("clip"), type: "text", start: 0, duration: 3, text, style: { ...DEFAULT_TEXT_STYLE, ...style }, animation: "rise" };
}

/** Times worth snapping to: clip edges, the playhead and zero. */
export function snapPoints(project: VideoProject, excludeClipId?: string, playhead?: number): number[] {
  const points = new Set<number>([0]);
  if (playhead !== undefined) points.add(round(playhead));
  for (const track of project.tracks) {
    for (const clip of track.clips as Clip[]) {
      if (clip.id === excludeClipId) continue;
      points.add(clip.start);
      points.add(round(clip.start + clip.duration));
    }
  }
  return [...points];
}

export function snap(value: number, points: number[], threshold: number): { value: number; snapped: number | null } {
  let best: number | null = null;
  for (const point of points) if (Math.abs(point - value) <= threshold && (best === null || Math.abs(point - value) < Math.abs(best - value))) best = point;
  return best === null ? { value, snapped: null } : { value: best, snapped: best };
}
