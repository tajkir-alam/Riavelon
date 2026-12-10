"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logActivity } from "@riavelon/core/activity";
import { importStock, searchStock, StockError, type StockItem } from "@riavelon/core/integrations/pexels";
import { deleteAsset, listAssets, updateAsset } from "@riavelon/core/repos/assets";
import { getTools } from "@riavelon/core/settings";
import { action, UserFacingError } from "@/server/action";
import { toAssetDTO } from "./dto";

const Kind = z.enum(["image", "video", "audio"]);

export const fetchAssets = action(
  z.object({ kind: Kind.optional(), query: z.string().max(100).optional(), offset: z.number().int().min(0).optional() }),
  async (input, { workspace }) => (await listAssets(workspace.id, { ...input, limit: 60 })).map(toAssetDTO),
);

export const renameAsset = action(
  z.object({ id: z.string(), name: z.string().trim().min(1).max(200), tags: z.array(z.string().max(40)).max(20).optional() }),
  async ({ id, ...patch }, { workspace }) => {
    const row = await updateAsset(workspace.id, id, patch);
    revalidatePath("/assets");
    return row ? toAssetDTO(row) : null;
  },
);

export const removeAsset = action(z.object({ id: z.string() }), async ({ id }, { workspace, user }) => {
  const row = await deleteAsset(workspace.id, id);
  if (row) await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "deleted", subjectType: "asset", subjectId: id, summary: `Deleted ${row.name}` });
  revalidatePath("/assets");
  return null;
});

export const searchStockMedia = action(
  z.object({ kind: z.enum(["image", "video"]), query: z.string().trim().min(2).max(100), orientation: z.enum(["landscape", "portrait", "square"]).optional() }),
  async ({ kind, query, orientation }, { workspace }) => {
    const tools = await getTools(workspace.id);
    if (!tools.pexelsKey) throw new UserFacingError("Add a free Pexels key in Settings → Tools to search stock media.");
    try {
      return await searchStock(tools.pexelsKey, kind, query, { orientation, perPage: 24 });
    } catch (error) {
      if (error instanceof StockError) throw new UserFacingError(error.message);
      throw error;
    }
  },
);

const StockItemSchema = z.object({
  id: z.string(),
  kind: z.enum(["image", "video"]),
  previewUrl: z.url(),
  downloadUrl: z.url(),
  width: z.number(),
  height: z.number(),
  duration: z.number().optional(),
  author: z.string(),
  authorUrl: z.string(),
  pageUrl: z.string(),
  alt: z.string(),
}) satisfies z.ZodType<StockItem>;

export const importStockMedia = action(StockItemSchema, async (item, { workspace, user }) => {
  try {
    const asset = await importStock(workspace.id, item, user.id);
    revalidatePath("/assets");
    return toAssetDTO(asset);
  } catch (error) {
    if (error instanceof StockError) throw new UserFacingError(error.message);
    throw error;
  }
});
