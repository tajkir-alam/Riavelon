import { and, desc, eq, ilike, inArray, sql, type SQL } from "drizzle-orm";
import { db, schema } from "../db";
import type { Asset, AssetKind } from "../db/schema";
import { newId } from "../id";
import { assertWithinLimit, EXT_BY_MIME, FileTooLargeError, storage, storageKey } from "../storage";

export type AssetFilter = { kind?: AssetKind; query?: string; origin?: Asset["origin"]; limit?: number; offset?: number };

export function listAssets(workspaceId: string, filter: AssetFilter = {}) {
  const where: SQL[] = [eq(schema.assets.workspaceId, workspaceId), eq(schema.assets.status, "ready")];
  if (filter.kind) where.push(eq(schema.assets.kind, filter.kind));
  if (filter.origin) where.push(eq(schema.assets.origin, filter.origin));
  if (filter.query) where.push(sql`(${ilike(schema.assets.name, `%${filter.query}%`)} or ${schema.assets.tags}::text ilike ${`%${filter.query}%`})`);
  return db.query.assets.findMany({
    where: and(...where),
    orderBy: desc(schema.assets.createdAt),
    limit: filter.limit ?? 120,
    offset: filter.offset ?? 0,
  });
}

export function getAsset(workspaceId: string, id: string) {
  return db.query.assets.findFirst({ where: and(eq(schema.assets.workspaceId, workspaceId), eq(schema.assets.id, id)) });
}

export function getAssets(workspaceId: string, ids: string[]) {
  if (!ids.length) return Promise.resolve([] as Asset[]);
  return db.query.assets.findMany({ where: and(eq(schema.assets.workspaceId, workspaceId), inArray(schema.assets.id, ids)) });
}

export function kindFromMime(mime: string): AssetKind | null {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  return null;
}

export type NewAssetMeta = {
  name: string;
  mime: string;
  origin: Asset["origin"];
  width?: number | null;
  height?: number | null;
  duration?: number | null;
  tags?: string[];
  attribution?: string | null;
  uploadedBy?: string | null;
};

/** Stores bytes produced server-side (stock imports, renders, generated images). */
export async function storeAsset(workspaceId: string, body: Buffer | Uint8Array, meta: NewAssetMeta): Promise<Asset> {
  const kind = kindFromMime(meta.mime);
  if (!kind) throw new Error(`Unsupported media type ${meta.mime}`);
  assertWithinLimit(kind, body.byteLength, meta.name);
  const id = newId("ast");
  const key = storageKey({ workspaceId, origin: meta.origin, kind, ext: EXT_BY_MIME[meta.mime] ?? "bin", userId: meta.uploadedBy, id });
  await storage().put(key, body, meta.mime);
  const [row] = await db
    .insert(schema.assets)
    .values({
      id,
      workspaceId,
      kind,
      name: meta.name,
      storageKey: key,
      mime: meta.mime,
      size: body.byteLength,
      width: meta.width ?? null,
      height: meta.height ?? null,
      duration: meta.duration ?? null,
      tags: meta.tags ?? [],
      origin: meta.origin,
      attribution: meta.attribution ?? null,
      uploadedBy: meta.uploadedBy ?? null,
      status: "ready",
    })
    .returning();
  return row;
}

/** Reserves an asset row for a direct browser upload; finalized after the PUT succeeds. */
export async function reserveUpload(workspaceId: string, meta: NewAssetMeta & { size: number }) {
  const kind = kindFromMime(meta.mime);
  if (!kind || !EXT_BY_MIME[meta.mime]) throw new Error("This file type isn't supported.");
  assertWithinLimit(kind, meta.size, meta.name);
  const id = newId("ast");
  const key = storageKey({ workspaceId, origin: meta.origin, kind, ext: EXT_BY_MIME[meta.mime], userId: meta.uploadedBy, id });
  await db.insert(schema.assets).values({
    id,
    workspaceId,
    kind,
    name: meta.name,
    storageKey: key,
    mime: meta.mime,
    size: meta.size,
    tags: meta.tags ?? [],
    origin: meta.origin,
    uploadedBy: meta.uploadedBy ?? null,
    status: "pending",
  });
  const upload = await storage().uploadUrl(key, meta.mime);
  return { id, key, ...upload };
}

export async function finalizeUpload(workspaceId: string, id: string, dims: { width?: number | null; height?: number | null; duration?: number | null }) {
  const asset = await db.query.assets.findFirst({ where: and(eq(schema.assets.workspaceId, workspaceId), eq(schema.assets.id, id)) });
  if (!asset) throw new Error("Upload not found");
  const size = await storage().size(asset.storageKey);
  if (size === null) throw new Error("The file didn't reach storage. Try again.");
  try {
    assertWithinLimit(asset.kind, size, asset.name);
  } catch (error) {
    if (error instanceof FileTooLargeError) {
      await storage().delete(asset.storageKey).catch(() => {});
      await db.delete(schema.assets).where(eq(schema.assets.id, id));
    }
    throw error;
  }
  const [row] = await db
    .update(schema.assets)
    .set({ status: "ready", size, width: dims.width ?? null, height: dims.height ?? null, duration: dims.duration ?? null })
    .where(eq(schema.assets.id, id))
    .returning();
  return row;
}

export async function updateAsset(workspaceId: string, id: string, patch: { name?: string; tags?: string[] }) {
  const [row] = await db.update(schema.assets).set(patch).where(and(eq(schema.assets.workspaceId, workspaceId), eq(schema.assets.id, id))).returning();
  return row;
}

export async function deleteAsset(workspaceId: string, id: string) {
  const [row] = await db.delete(schema.assets).where(and(eq(schema.assets.workspaceId, workspaceId), eq(schema.assets.id, id))).returning();
  if (row) await storage().delete(row.storageKey).catch(() => {});
  return row;
}
