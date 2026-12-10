import type { Asset } from "@riavelon/core/db/schema";

export type AssetDTO = {
  id: string;
  kind: Asset["kind"];
  name: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  duration: number | null;
  origin: Asset["origin"];
  attribution: string | null;
  tags: string[];
  url: string;
  createdAt: string;
};

export const toAssetDTO = (a: Asset): AssetDTO => ({
  id: a.id,
  kind: a.kind,
  name: a.name,
  mime: a.mime,
  size: a.size,
  width: a.width,
  height: a.height,
  duration: a.duration,
  origin: a.origin,
  attribution: a.attribution,
  tags: a.tags,
  url: `/api/assets/${a.id}`,
  createdAt: a.createdAt.toISOString(),
});
