import { z } from "zod";
import { generateImage, ImageGenerationError } from "../../integrations/openai-images";
import { importStock, searchStock, StockError } from "../../integrations/pexels";
import { getAsset, listAssets } from "../../repos/assets";
import { storage } from "../../storage";
import { defineTool, ToolError, type ToolResultContent } from "../tool";

const MAX_INLINE_IMAGE_BYTES = 3_500_000;
const INLINE_MIMES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

function pexelsKey(key: string | undefined) {
  if (!key) throw new ToolError("Stock search is not available: the owner has not added a Pexels key. Use the owner's assets or branded graphics instead.");
  return key;
}

const orientation = z.enum(["landscape", "portrait", "square"]).optional();

function stockSearchTool(kind: "image" | "video") {
  return defineTool({
    name: kind === "image" ? "search_stock_photos" : "search_stock_videos",
    description: `Search free ${kind === "image" ? "stock photos" : "stock video clips"} (Pexels). Use concrete visual queries in English ("barista pouring latte art close-up"), not abstract ones. Returns candidates with ids; look at promising ones with view_image, then call import_stock_media to add the chosen ones to the asset library.`,
    schema: z.object({ query: z.string().min(2).max(100), orientation, count: z.number().int().min(3).max(20).optional() }),
    run: async ({ query, orientation, count }, ctx) => {
      try {
        const items = await searchStock(pexelsKey(ctx.tools.pexelsKey), kind, query, { orientation, perPage: count ?? 10 });
        for (const item of items) ctx.stockResults.set(`${kind}:${item.id}`, item);
        if (!items.length) return "No results. Try a broader or different query.";
        return {
          results: items.map((i) => ({
            stockId: i.id,
            description: i.alt || "(no description)",
            width: i.width,
            height: i.height,
            ...(i.duration ? { durationSeconds: i.duration } : {}),
            by: i.author,
          })),
        };
      } catch (error) {
        if (error instanceof StockError) throw new ToolError(error.message);
        throw error;
      }
    },
  });
}

export const searchStockPhotos = stockSearchTool("image");
export const searchStockVideos = stockSearchTool("video");

export const importStockMedia = defineTool({
  name: "import_stock_media",
  description: "Import a stock photo or video found with search_stock_photos / search_stock_videos into the asset library, so it can be used in posts, designs and videos. Returns the new assetId.",
  schema: z.object({ kind: z.enum(["image", "video"]), stockId: z.string() }),
  run: async ({ kind, stockId }, ctx) => {
    const item = ctx.stockResults.get(`${kind}:${stockId}`);
    if (!item) throw new ToolError("Unknown stockId. Search first and use an id from the results.");
    try {
      const asset = await importStock(ctx.workspaceId, item);
      return { assetId: asset.id, name: asset.name, width: asset.width, height: asset.height, attribution: asset.attribution };
    } catch (error) {
      if (error instanceof StockError) throw new ToolError(error.message);
      throw error;
    }
  },
});

export const generateImageTool = defineTool({
  name: "generate_image",
  description:
    "Generate an original image with AI (about $0.06 each). Use for illustrations, abstract or conceptual backgrounds and scenes stock can't provide. Never for the owner's real products, real people, logos or text-heavy images (put text in a design instead). Write a detailed visual prompt: subject, setting, composition, lighting, style, colours (you may reference the brand colours).",
  schema: z.object({ prompt: z.string().min(20).max(2000), shape: z.enum(["square", "portrait", "landscape"]).optional() }),
  run: async ({ prompt, shape }, ctx) => {
    if (!ctx.tools.imageGeneration || !ctx.tools.openaiKey) throw new ToolError("Image generation is not available in this workspace. Use stock media, the owner's assets or a branded graphic.");
    try {
      const asset = await generateImage(ctx.workspaceId, ctx.tools.openaiKey, prompt, shape ?? "square");
      return { assetId: asset.id, width: asset.width, height: asset.height };
    } catch (error) {
      if (error instanceof ImageGenerationError) throw new ToolError(error.message);
      throw error;
    }
  },
});

export const listAssetsTool = defineTool({
  name: "list_assets",
  description:
    "List media in the owner's asset library (their uploads, earlier imports, renders). Prefer the owner's own photos and footage over stock when they fit. Filter by kind and a search term matched against names and tags.",
  schema: z.object({
    kind: z.enum(["image", "video", "audio"]).optional(),
    query: z.string().max(80).optional(),
    origin: z.enum(["upload", "stock", "generated", "render"]).optional(),
    limit: z.number().int().min(1).max(60).optional(),
  }),
  run: async ({ kind, query, origin, limit }, ctx) => {
    const assets = await listAssets(ctx.workspaceId, { kind, query, origin, limit: limit ?? 30 });
    if (!assets.length) return "No matching assets.";
    return {
      assets: assets.map((a) => ({
        assetId: a.id,
        kind: a.kind,
        name: a.name,
        tags: a.tags,
        origin: a.origin,
        ...(a.width && a.height ? { size: `${a.width}×${a.height}` } : {}),
        ...(a.duration ? { durationSeconds: Math.round(a.duration * 10) / 10 } : {}),
      })),
    };
  },
});

export const viewImage = defineTool({
  name: "view_image",
  description: "Look at an image to judge whether it fits (subject, mood, composition, empty space for text, quality). Pass an assetId from the library or a stockId from the latest stock photo search.",
  schema: z.object({ assetId: z.string().optional(), stockId: z.string().optional() }).refine((v) => v.assetId || v.stockId, "Pass assetId or stockId"),
  run: async ({ assetId, stockId }, ctx): Promise<ToolResultContent> => {
    if (stockId) {
      const item = ctx.stockResults.get(`image:${stockId}`) ?? ctx.stockResults.get(`video:${stockId}`);
      if (!item) throw new ToolError("Unknown stockId. Search first.");
      return [
        { type: "image", source: { type: "url", url: item.previewUrl } },
        { type: "text", text: `${item.kind} ${item.id}: ${item.alt || "no description"} (${item.width}×${item.height})` },
      ];
    }
    return viewAsset(ctx.workspaceId, assetId!);
  },
});

export async function viewAsset(workspaceId: string, assetId: string): Promise<Exclude<ToolResultContent, string>> {
  const asset = await getAsset(workspaceId, assetId);
  if (!asset) throw new ToolError("Asset not found.");
  if (asset.kind !== "image") throw new ToolError(`This is a ${asset.kind}; only images can be viewed. Use its name, tags and duration to judge it.`);
  if (!INLINE_MIMES.has(asset.mime)) throw new ToolError(`Cannot view ${asset.mime} images.`);
  if (asset.size > MAX_INLINE_IMAGE_BYTES) throw new ToolError("The image is too large to view; judge it from its name and tags.");
  const data = (await storage().getBuffer(asset.storageKey)).toString("base64");
  return [
    { type: "image", source: { type: "base64", media_type: asset.mime as "image/jpeg", data } },
    { type: "text", text: `${asset.name} (${asset.width ?? "?"}×${asset.height ?? "?"}, ${asset.origin})` },
  ];
}

export function mediaTools(options: { stock: boolean; generation: boolean }) {
  return [
    listAssetsTool,
    viewImage,
    ...(options.stock ? [searchStockPhotos, searchStockVideos, importStockMedia] : []),
    ...(options.generation ? [generateImageTool] : []),
  ];
}
