import { z } from "zod";
import type { DesignDocument } from "./types";

const color = z.string().max(64);
const num = z.number().finite();
const gradient = z.object({
  type: z.enum(["linear", "radial"]),
  angle: num,
  stops: z.array(z.object({ offset: z.number().min(0).max(1), color })).min(1).max(8),
});
const fill = z.union([color, gradient]);
const shadow = z.object({ color, blur: z.number().min(0).max(500), x: num, y: num });

const base = {
  id: z.string().min(1).max(64),
  name: z.string().max(120).optional(),
  x: num,
  y: num,
  width: z.number().positive().max(20000),
  height: z.number().positive().max(20000),
  rotation: num,
  opacity: z.number().min(0).max(1),
  locked: z.boolean().optional(),
  hidden: z.boolean().optional(),
  slot: z.string().max(40).optional(),
};

const element = z.discriminatedUnion("type", [
  z.object({
    ...base,
    type: z.literal("text"),
    text: z.string().max(5000),
    fontFamily: z.string().min(1).max(80),
    fontSize: z.number().positive().max(2000),
    fontWeight: z.number().int().min(100).max(900),
    italic: z.boolean().optional(),
    fill: color,
    align: z.enum(["left", "center", "right"]),
    lineHeight: z.number().min(0.5).max(4),
    letterSpacing: z.number().min(-0.5).max(2),
    uppercase: z.boolean().optional(),
    underline: z.boolean().optional(),
    stroke: color.optional(),
    strokeWidth: z.number().min(0).max(200).optional(),
    autoFit: z.boolean().optional(),
    verticalAlign: z.enum(["top", "middle", "bottom"]).optional(),
    shadow: shadow.optional(),
  }),
  z.object({
    ...base,
    type: z.enum(["rect", "ellipse"]),
    fill,
    stroke: color.optional(),
    strokeWidth: z.number().min(0).max(500).optional(),
    radius: z.number().min(0).max(10000).optional(),
    shadow: shadow.optional(),
  }),
  z.object({
    ...base,
    type: z.literal("image"),
    assetId: z.string().max(64).optional(),
    src: z.string().max(2048).regex(/^(\/|data:image\/)/, "Images must come from the asset library").optional(),
    fit: z.enum(["cover", "contain"]),
    radius: z.number().min(0).max(10000).optional(),
    stroke: color.optional(),
    strokeWidth: z.number().min(0).max(500).optional(),
    shadow: shadow.optional(),
  }),
  z.object({ ...base, type: z.literal("svg"), markup: z.string().max(200_000).refine((m) => !/<script|on\w+=|javascript:|<foreignObject/i.test(m), "Unsafe SVG markup") }),
]);

export const DesignDocumentSchema = z.object({
  version: z.literal(1),
  width: z.number().int().min(16).max(8000),
  height: z.number().int().min(16).max(8000),
  background: fill,
  elements: z.array(element).max(400),
  source: z.object({ templateId: z.string().max(64), preset: z.string().max(64), slots: z.record(z.string(), z.string().max(5000)) }).optional(),
}) satisfies z.ZodType<DesignDocument>;
