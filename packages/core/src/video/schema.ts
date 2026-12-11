import { z } from "zod";
import { STORYBOARD_STYLES } from "./storyboard";
import { MAX_VIDEO_SECONDS, TEXT_ANIMATIONS, TRANSITIONS } from "./types";

const time = z.number().min(0).max(MAX_VIDEO_SECONDS);
const length = z.number().min(0.1).max(MAX_VIDEO_SECONDS);
const fraction = z.number().min(-1).max(2);
const color = z.string().trim().min(1).max(64);
const id = z.string().min(1).max(64);
const transition = z.enum(TRANSITIONS);

const box = z.object({ x: fraction, y: fraction, width: z.number().min(0.01).max(2), height: z.number().min(0.01).max(2) });

const mediaClip = z.object({
  id,
  type: z.enum(["video", "image"]),
  start: time,
  duration: length,
  assetId: id,
  trimStart: z.number().min(0).max(3600),
  fit: z.enum(["cover", "contain"]),
  volume: z.number().min(0).max(1),
  kenBurns: z.boolean(),
  transitionIn: transition,
  transitionOut: transition,
  box: box.optional(),
});

const colorClip = z.object({
  id,
  type: z.literal("color"),
  start: time,
  duration: length,
  color,
  color2: color.optional(),
  transitionIn: transition,
  transitionOut: transition,
});

const textStyle = z.object({
  fontFamily: z.string().min(1).max(80),
  fontSize: z.number().min(0.005).max(0.5),
  fontWeight: z.number().int().min(100).max(900),
  color,
  background: color.optional(),
  align: z.enum(["left", "center", "right"]),
  x: fraction,
  y: fraction,
  width: z.number().min(0.05).max(2),
  uppercase: z.boolean().optional(),
  lineHeight: z.number().min(0.6).max(3).optional(),
  letterSpacing: z.number().min(-0.2).max(1).optional(),
  shadow: z.boolean().optional(),
});

const textClip = z.object({ id, type: z.literal("text"), start: time, duration: length, text: z.string().max(500), style: textStyle, animation: z.enum(TEXT_ANIMATIONS) });

const audioClip = z.object({
  id,
  type: z.literal("audio"),
  start: time,
  duration: length,
  assetId: id,
  trimStart: z.number().min(0).max(3600),
  volume: z.number().min(0).max(1),
  fadeIn: z.number().min(0).max(30),
  fadeOut: z.number().min(0).max(30),
});

const track = z.discriminatedUnion("kind", [
  z.object({ id, kind: z.literal("visual"), name: z.string().max(60), muted: z.boolean().optional(), hidden: z.boolean().optional(), clips: z.array(z.union([mediaClip, colorClip])).max(400) }),
  z.object({ id, kind: z.literal("text"), name: z.string().max(60), hidden: z.boolean().optional(), clips: z.array(textClip).max(400) }),
  z.object({ id, kind: z.literal("audio"), name: z.string().max(60), muted: z.boolean().optional(), clips: z.array(audioClip).max(100) }),
]);

export const StoryboardSceneSchema = z.object({
  media: z.object({ assetId: id, kind: z.enum(["image", "video"]), trimStart: z.number().min(0).max(3600).optional(), still: z.boolean().optional() }).optional(),
  background: color.optional(),
  headline: z.string().max(140).optional(),
  subtext: z.string().max(240).optional(),
  caption: z.string().max(200).optional(),
  duration: z.number().min(0.5).max(60),
});

const card = z.object({ headline: z.string().max(140).optional(), subtext: z.string().max(240).optional() });

export const StoryboardInputSchema = z.object({
  aspect: z.enum(["9:16", "1:1", "4:5", "16:9"]),
  style: z.enum(STORYBOARD_STYLES),
  scenes: z.array(StoryboardSceneSchema).min(1).max(30),
  musicAssetId: id.optional(),
  musicVolume: z.number().min(0).max(1).optional(),
  intro: card.optional(),
  outro: z.union([card, z.literal(false)]).optional(),
});

export const VideoProjectSchema = z.object({
  version: z.literal(1),
  width: z.number().int().min(240).max(3840),
  height: z.number().int().min(240).max(3840),
  fps: z.number().int().min(12).max(60),
  background: color,
  tracks: z.array(track).max(24),
  source: StoryboardInputSchema.optional(),
});

