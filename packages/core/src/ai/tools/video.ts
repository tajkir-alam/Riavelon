import { z } from "zod";
import { getAssets } from "../../repos/assets";
import { addDeliverables } from "../../repos/assignments";
import { createVideo, getVideo, queueVideoRender, updateVideo } from "../../repos/videos";
import { DESIGN_PRESETS } from "../../design";
import { buildStoryboard, INTRO_SECONDS, MAX_VIDEO_SECONDS, OUTRO_SECONDS, projectDuration, STORYBOARD_STYLES, STYLE_LABELS, StoryboardInputSchema, VIDEO_ASPECTS, type StoryboardInput } from "../../video";
import { defineTool, requireAssignment, ToolError, type AgentContext } from "../tool";

const styles = STORYBOARD_STYLES.map((s) => `${s} (${STYLE_LABELS[s].description})`).join("; ");

const storyboardDescription = `A video is described as a storyboard: an ordered list of scenes. Each scene shows an image or video clip from the asset library (or a solid colour); all styles except minimal add a slow zoom to images so stills feel alive. Good scene images are the owner's own photos (view them first) and graphics you designed with create_design (use the image asset it returns), so a video needs no footage at all. Designed graphics are shown whole, without zoom or overlay text (they carry their own), and must be made in the video's shape. Each scene has an optional headline, subtext and a small caption for sound-off viewing, for a duration in seconds. A brand intro card (${INTRO_SECONDS} s) is optional; a brand outro card with the logo (${OUTRO_SECONDS} s) is added unless outro is false. Both count toward the length the owner asked for. Styles: ${styles}. Keep headlines short (2–6 words) and scenes 1.5–4 s for social; the first 2 seconds must hook. Music must be an audio asset from the library.`;

async function validate(ctx: AgentContext, input: StoryboardInput) {
  const ids = [...new Set([...input.scenes.flatMap((s) => (s.media ? [s.media.assetId] : [])), ...(input.musicAssetId ? [input.musicAssetId] : [])])];
  const assets = new Map((await getAssets(ctx.workspaceId, ids)).map((a) => [a.id, a]));
  input.scenes.forEach((scene, i) => {
    if (!scene.media) return;
    const asset = assets.get(scene.media.assetId);
    if (!asset) throw new ToolError(`Scene ${i + 1}: unknown assetId ${scene.media.assetId}.`);
    if (asset.kind !== scene.media.kind) throw new ToolError(`Scene ${i + 1}: asset ${asset.id} is a ${asset.kind}, not a ${scene.media.kind}.`);
    if (asset.kind === "video" && asset.duration && (scene.media.trimStart ?? 0) >= asset.duration) throw new ToolError(`Scene ${i + 1}: trimStart is past the end of the clip (${asset.duration.toFixed(1)} s).`);
    if (asset.origin === "render" && asset.kind === "image") {
      const frame = VIDEO_ASPECTS.find((a) => a.id === input.aspect)!;
      const ratio = frame.width / frame.height;
      if (asset.width && asset.height && Math.abs(asset.width / asset.height - ratio) > 0.03) {
        const fits = DESIGN_PRESETS.filter((p) => Math.abs(p.width / p.height - ratio) < 0.03).map((p) => p.id);
        throw new ToolError(`Scene ${i + 1}: graphic ${asset.id} is ${asset.width}×${asset.height}, which would be cropped in a ${input.aspect} video. Make it at size ${fits.join(" or ")} (update_design size) and use the new render.`);
      }
      scene.media.still = true;
      delete scene.headline;
      delete scene.subtext;
      delete scene.caption;
    }
  });
  if (input.musicAssetId && assets.get(input.musicAssetId)?.kind !== "audio") throw new ToolError("musicAssetId must be an audio asset.");
}

function build(ctx: AgentContext, input: StoryboardInput) {
  const project = buildStoryboard(input, ctx.kit);
  const seconds = projectDuration(project);
  if (seconds > MAX_VIDEO_SECONDS) throw new ToolError(`The video would be ${Math.round(seconds)} s; the maximum is ${MAX_VIDEO_SECONDS} s. Shorten the scenes.`);
  return { project, seconds };
}

export const createVideoTool = defineTool({
  name: "create_video",
  description: `Create a short branded video (reel, story, promo) as a deliverable and start rendering it to MP4. ${storyboardDescription} Returns the videoId; attach it to a post with create_post videoId.`,
  schema: StoryboardInputSchema.extend({ name: z.string().min(3).max(100).describe("Internal name, e.g. 'Sourdough reel, 15s'") }),
  run: async ({ name, ...storyboard }, ctx) => {
    const a = requireAssignment(ctx);
    await validate(ctx, storyboard);
    const { project, seconds } = build(ctx, storyboard);
    const video = await createVideo(ctx.workspaceId, { name, project, createdBy: "riavelon", assignmentId: a.id });
    await addDeliverables(ctx.workspaceId, a.id, [{ kind: "video", id: video.id, title: name }]);
    await queueVideoRender(ctx.workspaceId, video.id);
    return { videoId: video.id, durationSeconds: Math.round(seconds * 10) / 10, width: project.width, height: project.height, render: "queued" };
  },
});

export const updateVideoTool = defineTool({
  name: "update_video",
  description: "Revise a video you created from a storyboard: pass only the storyboard fields to change (scenes replaces all scenes). The video is rebuilt and re-rendered. Videos the owner edited by hand cannot be rebuilt; create a new one instead.",
  schema: StoryboardInputSchema.partial().extend({ videoId: z.string(), name: z.string().min(3).max(100).optional() }),
  run: async ({ videoId, name, ...patch }, ctx) => {
    const a = requireAssignment(ctx);
    const video = await getVideo(ctx.workspaceId, videoId);
    if (!video) throw new ToolError("Unknown videoId.");
    if (!video.project.source) throw new ToolError("This video was edited by hand, so it can't be rebuilt from a storyboard. Create a new video instead.");
    const storyboard: StoryboardInput = { ...video.project.source, ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) };
    await validate(ctx, storyboard);
    const { project, seconds } = build(ctx, storyboard);
    await updateVideo(ctx.workspaceId, videoId, { project, ...(name ? { name } : {}) });
    await addDeliverables(ctx.workspaceId, a.id, [{ kind: "video", id: videoId, title: name ?? video.name }]);
    await queueVideoRender(ctx.workspaceId, videoId);
    return { videoId, durationSeconds: Math.round(seconds * 10) / 10, render: "queued" };
  },
});

export const VIDEO_TOOLS = [createVideoTool, updateVideoTool];
