import { describe, expect, it } from "vitest";
import { addTrack, clipFromAsset, duplicateClip, findClip, freeSlot, insertClip, moveClip, newTextClip, removeClip, snap, snapPoints, splitClip, trimClip } from "./edit";
import { newBlankProject, projectDuration, type MediaClip, type VideoProject } from "./types";

const video = (id: string, start: number, duration: number, trimStart = 0): MediaClip => ({
  id,
  type: "video",
  assetId: `ast_${id}`,
  start,
  duration,
  trimStart,
  fit: "cover",
  volume: 1,
  kenBurns: false,
  transitionIn: "fade",
  transitionOut: "fade",
});

function project(): VideoProject {
  const p = newBlankProject("9:16");
  const scenes = p.tracks[0];
  return { ...p, tracks: [{ ...scenes, clips: [video("a", 0, 4, 1), video("b", 4, 3)] } as typeof scenes, ...p.tracks.slice(1)] };
}

describe("video editing", () => {
  it("finds a free slot without overlapping", () => {
    const p = project();
    expect(freeSlot(p.tracks[0], 2, 1)).toBe(7);
    expect(freeSlot(p.tracks[0], 2, 1, "a")).toBe(1);
  });

  it("moves clips into the nearest gap on a track of the same kind", () => {
    const p = moveClip(project(), "b", 1);
    expect(findClip(p, "b")!.clip.start).toBe(4);
    const moved = moveClip(project(), "b", 10);
    expect(findClip(moved, "b")!.clip.start).toBe(10);
    const base = project();
    const wrongKind = moveClip(base, "b", 10, base.tracks[2].id);
    expect(findClip(wrongKind, "b")!.track.id).toBe(base.tracks[0].id);
  });

  it("trims the start edge and keeps the source in sync", () => {
    const p = trimClip(project(), "a", "start", 0.5);
    expect(findClip(p, "a")!.clip).toMatchObject({ start: 0.5, duration: 3.5, trimStart: 1.5 });
    const limited = trimClip(project(), "a", "start", -5);
    expect(findClip(limited, "a")!.clip).toMatchObject({ start: 0, trimStart: 1 });
  });

  it("trims the end edge up to the next clip and the source length", () => {
    expect(findClip(trimClip(project(), "a", "end", 9), "a")!.clip.duration).toBe(4);
    expect(findClip(trimClip(project(), "b", "end", 20, 5), "b")!.clip.duration).toBe(5);
    expect(findClip(trimClip(project(), "b", "end", 0), "b")!.clip.duration).toBe(0.2);
  });

  it("splits a clip at the playhead", () => {
    const { project: p, rightId } = splitClip(project(), "a", 1.5);
    expect(findClip(p, "a")!.clip).toMatchObject({ duration: 1.5, transitionOut: "none" });
    expect(findClip(p, rightId!)!.clip).toMatchObject({ start: 1.5, duration: 2.5, trimStart: 2.5, transitionIn: "none" });
    expect(splitClip(project(), "a", 0.1).rightId).toBeNull();
  });

  it("duplicates after the original and removes", () => {
    const { project: p, copyId } = duplicateClip(project(), "a");
    expect(findClip(p, copyId!)!.clip.start).toBe(7);
    expect(findClip(removeClip(p, "a"), "a")).toBeNull();
  });

  it("inserts media and text, creating tracks when needed", () => {
    const base = { ...project(), tracks: project().tracks.filter((t) => t.kind !== "text") };
    const withText = insertClip(base, newTextClip("Hi"), 2);
    expect(withText.tracks.some((t) => t.kind === "text" && t.clips.length === 1)).toBe(true);
    const audio = clipFromAsset({ id: "ast_m", kind: "audio", duration: 60 }, projectDuration(base));
    expect(audio.duration).toBe(7);
    const withVideo = insertClip(base, clipFromAsset({ id: "ast_v", kind: "video", duration: 8 }, 7), 7);
    expect(projectDuration(withVideo)).toBe(15);
  });

  it("adds tracks next to their kind", () => {
    const { project: p, trackId } = addTrack(project(), "visual");
    expect(p.tracks.findIndex((t) => t.id === trackId)).toBe(2);
  });

  it("snaps to nearby edges", () => {
    const points = snapPoints(project(), "b", 5.5);
    expect(snap(3.95, points, 0.1)).toEqual({ value: 4, snapped: 4 });
    expect(snap(5.45, points, 0.1).value).toBe(5.5);
    expect(snap(2, points, 0.1).snapped).toBeNull();
  });
});
