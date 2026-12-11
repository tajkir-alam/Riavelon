import { describe, expect, it } from "vitest";
import { DEFAULT_COLORS, DEFAULT_FONTS, type BrandKit } from "../domain";
import { buildStoryboard, readableOn, shade, type StoryboardInput } from "./storyboard";
import { audioSegments, textState, visualLayers } from "./timeline";
import { projectAssetIds, projectDuration, type VideoProject, type VisualTrack } from "./types";

const kit: BrandKit = { colors: DEFAULT_COLORS, fonts: DEFAULT_FONTS, logoAssetId: "ast_logo", businessName: "Bloom Bakery" };

const input: StoryboardInput = {
  aspect: "9:16",
  style: "bold",
  scenes: [
    { media: { assetId: "ast_a", kind: "video", trimStart: 2 }, headline: "Fresh every morning", subtext: "Baked at 5am", duration: 4 },
    { media: { assetId: "ast_b", kind: "image" }, headline: "Sourdough Saturdays", caption: "Pre-order online", duration: 3.5 },
    { background: "#F8E7C9", headline: "Visit us today", duration: 3 },
  ],
  musicAssetId: "ast_music",
};

const visual = (p: VideoProject, name: string) => p.tracks.find((t): t is VisualTrack => t.kind === "visual" && t.name === name)!;

describe("buildStoryboard", () => {
  it("shows still images (designed graphics) without the slow zoom", () => {
    const p = buildStoryboard({ ...input, scenes: [{ media: { assetId: "ast_g", kind: "image", still: true }, duration: 3 }, { media: { assetId: "ast_b", kind: "image" }, duration: 3 }] }, kit);
    const [still, photo] = visual(p, "Scenes").clips as { kenBurns?: boolean }[];
    expect(still.kenBurns).toBe(false);
    expect(photo.kenBurns).toBe(true);
  });

  it("lays scenes back to back with a brand outro", () => {
    const p = buildStoryboard(input, kit);
    const scenes = visual(p, "Scenes").clips;
    expect(p.width).toBe(1080);
    expect(p.height).toBe(1920);
    expect(scenes.map((c) => c.start)).toEqual([0, 4, 7.5, 10.5]);
    expect(scenes[0].transitionIn).toBe("none");
    expect(scenes[1].transitionIn).toBe("slide");
    expect(projectDuration(p)).toBe(13.5);
    expect(p.source).toEqual(input);
  });

  it("adds an intro card when asked and keeps the first cut hard", () => {
    const p = buildStoryboard({ ...input, intro: { headline: "New menu" } }, kit);
    const scenes = visual(p, "Scenes").clips;
    expect(scenes[0].type).toBe("color");
    expect(scenes[0].transitionIn).toBe("none");
    expect(scenes[1].start).toBe(2.2);
    expect(projectDuration(p)).toBeCloseTo(15.7);
  });

  it("resolves brand colour tokens in scene backgrounds", () => {
    const p = buildStoryboard({ aspect: "1:1", style: "minimal", outro: false, scenes: [{ background: "$secondary", headline: "Hi", duration: 2 }] }, kit);
    const scene = visual(p, "Scenes").clips[0];
    expect(scene.type === "color" && scene.color).toBe(DEFAULT_COLORS.secondary);
  });

  it("drops the outro when disabled and the music follows the full length", () => {
    const p = buildStoryboard({ ...input, outro: false }, kit);
    expect(projectDuration(p)).toBe(10.5);
    const music = p.tracks.find((t) => t.kind === "audio")!.clips[0];
    expect(music).toMatchObject({ start: 0, duration: 10.5, assetId: "ast_music" });
  });

  it("mutes scene video under music and puts the logo on intro and outro cards", () => {
    const p = buildStoryboard({ ...input, intro: {} }, kit);
    const first = visual(p, "Scenes").clips.find((c) => c.type === "video")!;
    expect(first.type === "video" && first.volume).toBe(0);
    const logos = visual(p, "Overlays").clips.filter((c) => c.type === "image" && c.assetId === "ast_logo");
    expect(logos).toHaveLength(2);
    expect(projectAssetIds(p).sort()).toEqual(["ast_a", "ast_b", "ast_logo", "ast_music"]);
  });

  it("never butts overlay clips together, so the intro logo cannot linger under the next scrim", () => {
    const overlays = visual(buildStoryboard({ ...input, intro: {} }, kit), "Overlays").clips;
    for (let i = 1; i < overlays.length; i++) {
      const touches = Math.abs(overlays[i].start - (overlays[i - 1].start + overlays[i - 1].duration)) < 0.01;
      if (touches) expect([overlays[i - 1].type, overlays[i].type, overlays[i].transitionIn]).toEqual(["color", "color", "none"]);
    }
  });

  it("varies typography and transitions by style", () => {
    const elegant = buildStoryboard({ ...input, style: "elegant" }, kit);
    const energetic = buildStoryboard({ ...input, style: "energetic" }, kit);
    const titles = (p: VideoProject) => p.tracks.find((t) => t.name === "Titles")!.clips;
    expect((titles(elegant)[0] as { style: { fontFamily: string } }).style.fontFamily).toBe("Playfair Display");
    expect(visual(energetic, "Scenes").clips[1].transitionIn).toBe("zoom");
    expect(visual(energetic, "Scenes").clips[2].transitionIn).toBe("wipe");
  });

  it("clamps silly scene durations", () => {
    const p = buildStoryboard({ aspect: "1:1", style: "minimal", scenes: [{ duration: 0 }, { duration: 999 }], outro: false }, kit);
    expect(visual(p, "Scenes").clips.map((c) => c.duration)).toEqual([1, 30]);
  });

  it("skips an empty brand card", () => {
    const p = buildStoryboard({ ...input, scenes: [{ duration: 2 }] }, { ...kit, businessName: "", logoAssetId: null });
    expect(projectDuration(p)).toBe(2);
  });
});

describe("projectDuration", () => {
  it("is the end of the latest clip on any track", () => {
    const p: VideoProject = {
      version: 1,
      width: 1080,
      height: 1080,
      fps: 30,
      background: "#000",
      tracks: [
        { id: "v", kind: "visual", name: "V", clips: [{ id: "c", type: "color", color: "#fff", start: 0, duration: 3, transitionIn: "none", transitionOut: "none" }] },
        { id: "a", kind: "audio", name: "A", clips: [{ id: "m", type: "audio", assetId: "x", start: 1, duration: 4.25, trimStart: 0, volume: 1, fadeIn: 0, fadeOut: 0 }] },
      ],
    };
    expect(projectDuration(p)).toBe(5.25);
    expect(projectDuration({ ...p, tracks: [] })).toBe(0);
  });
});

describe("timeline", () => {
  it("keeps the outgoing clip under an incoming transition", () => {
    const p = buildStoryboard(input, kit);
    const track = visual(p, "Scenes");
    const during = visualLayers(track, 4.1);
    expect(during).toHaveLength(2);
    expect(during[0].outgoing?.kind).toBe("slide");
    expect(during[1].enter?.progress).toBeCloseTo(0.2);
    expect(visualLayers(track, 5)).toHaveLength(1);
  });

  it("fades text in and out", () => {
    const clip = { duration: 3, text: "Hello" };
    expect(textState("fade", clip, 0).alpha).toBe(0);
    expect(textState("fade", clip, 1.5).alpha).toBe(1);
    expect(textState("fade", clip, 2.9).alpha).toBeLessThan(0.5);
    expect(textState("typewriter", clip, 0).visibleChars).toBe(0);
    expect(textState("typewriter", clip, 2).visibleChars).toBe(5);
  });

  it("mixes music and unmuted video audio", () => {
    const p = buildStoryboard({ ...input, musicAssetId: undefined }, kit);
    expect(audioSegments(p).map((s) => s.assetId)).toEqual(["ast_a"]);
    expect(audioSegments(buildStoryboard(input, kit)).map((s) => s.assetId)).toEqual(["ast_music"]);
  });
});

describe("colour helpers", () => {
  it("picks readable ink and shades", () => {
    expect(readableOn("#FFFFFF", DEFAULT_COLORS)).toBe(DEFAULT_COLORS.dark);
    expect(readableOn("#111111", DEFAULT_COLORS)).toBe(DEFAULT_COLORS.light);
    expect(shade("#ffffff", -0.5)).toBe("#808080");
  });
});
