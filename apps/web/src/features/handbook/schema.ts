import { z } from "zod";
import { FONT_FAMILIES } from "@riavelon/core/design";
import { PLATFORM_IDS } from "@riavelon/core/domain";
import type { Handbook } from "@riavelon/core/db/schema";

const text = (max: number) => z.string().trim().max(max);
const list = (maxItems: number, maxLength = 160) => z.array(z.string().trim().min(1).max(maxLength)).max(maxItems);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex colour");
const font = z.enum(FONT_FAMILIES);

export const HandbookPatchSchema = z
  .object({
    businessName: text(120).min(1, "Add the business name"),
    tagline: text(200),
    industry: text(120),
    description: text(3000),
    website: text(300),
    location: text(200),
    offerings: text(3000),
    audience: text(2000),
    audiencePains: text(2000),
    competitors: text(1500),
    voice: z.object({
      formality: z.number().min(0).max(100),
      playfulness: z.number().min(0).max(100),
      boldness: z.number().min(0).max(100),
      expertise: z.number().min(0).max(100),
      emoji: z.enum(["none", "light", "expressive"]),
      personality: list(10, 40),
      sampleCaption: text(2200),
    }),
    colors: z.object({ primary: hex, secondary: hex, accent: hex, dark: hex, light: hex }),
    fonts: z.object({ heading: font, body: font }),
    logoAssetId: z.string().max(64).nullable(),
    platforms: z.array(z.enum(PLATFORM_IDS)).max(PLATFORM_IDS.length),
    postsPerWeek: z.number().int().min(0).max(50),
    goals: list(12, 120),
    contentPillars: list(12, 120),
    hashtags: list(30, 60).transform((tags) => [...new Set(tags.map((t) => t.replace(/^#+/, "").replace(/\s+/g, "")).filter(Boolean))]),
    doRules: list(30, 300),
    dontRules: list(30, 300),
    language: text(60).min(1),
  })
  .partial();

export type HandbookPatchInput = z.input<typeof HandbookPatchSchema>;

export type HandbookDraft = Pick<
  Handbook,
  | "businessName"
  | "tagline"
  | "industry"
  | "description"
  | "website"
  | "location"
  | "offerings"
  | "audience"
  | "audiencePains"
  | "competitors"
  | "voice"
  | "colors"
  | "fonts"
  | "logoAssetId"
  | "platforms"
  | "postsPerWeek"
  | "goals"
  | "contentPillars"
  | "hashtags"
  | "doRules"
  | "dontRules"
  | "language"
>;

export function toDraft(h: Handbook): HandbookDraft {
  return {
    businessName: h.businessName,
    tagline: h.tagline,
    industry: h.industry,
    description: h.description,
    website: h.website,
    location: h.location,
    offerings: h.offerings,
    audience: h.audience,
    audiencePains: h.audiencePains,
    competitors: h.competitors,
    voice: h.voice,
    colors: h.colors,
    fonts: h.fonts,
    logoAssetId: h.logoAssetId,
    platforms: h.platforms,
    postsPerWeek: h.postsPerWeek,
    goals: h.goals,
    contentPillars: h.contentPillars,
    hashtags: h.hashtags,
    doRules: h.doRules,
    dontRules: h.dontRules,
    language: h.language,
  };
}
