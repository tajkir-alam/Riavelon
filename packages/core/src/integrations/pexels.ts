import { storeAsset } from "../repos/assets";
import { recordUsage } from "../repos/usage";

export type StockItem = {
  id: string;
  kind: "image" | "video";
  previewUrl: string;
  downloadUrl: string;
  width: number;
  height: number;
  duration?: number;
  author: string;
  authorUrl: string;
  pageUrl: string;
  alt: string;
};

type PexelsPhoto = {
  id: number;
  width: number;
  height: number;
  url: string;
  alt: string;
  photographer: string;
  photographer_url: string;
  src: { large2x: string; large: string; medium: string; original: string };
};

type PexelsVideo = {
  id: number;
  width: number;
  height: number;
  duration: number;
  url: string;
  image: string;
  user: { name: string; url: string };
  video_files: { quality: string | null; file_type: string; width: number | null; height: number | null; link: string }[];
};

export class StockError extends Error {}

async function pexels<T>(apiKey: string, path: string): Promise<T> {
  const res = await fetch(`https://api.pexels.com${path}`, { headers: { Authorization: apiKey }, signal: AbortSignal.timeout(15_000) });
  if (res.status === 401 || res.status === 403) throw new StockError("The Pexels key was rejected. Check it in Settings → Tools.");
  if (res.status === 429) throw new StockError("Pexels rate limit reached. Try again in a little while.");
  if (!res.ok) throw new StockError(`Pexels search failed (${res.status})`);
  return (await res.json()) as T;
}

export type Orientation = "landscape" | "portrait" | "square";

export async function searchStock(apiKey: string, kind: "image" | "video", query: string, options: { orientation?: Orientation; perPage?: number } = {}): Promise<StockItem[]> {
  const params = new URLSearchParams({ query, per_page: String(options.perPage ?? 18) });
  if (options.orientation) params.set("orientation", options.orientation);

  if (kind === "image") {
    const data = await pexels<{ photos: PexelsPhoto[] }>(apiKey, `/v1/search?${params}`);
    return data.photos.map((p) => ({
      id: String(p.id),
      kind: "image",
      previewUrl: p.src.medium,
      downloadUrl: p.src.large2x,
      width: p.width,
      height: p.height,
      author: p.photographer,
      authorUrl: p.photographer_url,
      pageUrl: p.url,
      alt: p.alt,
    }));
  }

  const data = await pexels<{ videos: PexelsVideo[] }>(apiKey, `/videos/search?${params}`);
  return data.videos.flatMap((v) => {
    const files = v.video_files.filter((f) => f.file_type === "video/mp4" && f.width && f.height);
    const best = files.filter((f) => Math.max(f.width!, f.height!) <= 1920).sort((a, b) => b.width! * b.height! - a.width! * a.height!)[0] ?? files[0];
    if (!best) return [];
    return [{
      id: String(v.id),
      kind: "video" as const,
      previewUrl: v.image,
      downloadUrl: best.link,
      width: best.width!,
      height: best.height!,
      duration: v.duration,
      author: v.user.name,
      authorUrl: v.user.url,
      pageUrl: v.url,
      alt: v.url.split("/").filter(Boolean).pop()?.replace(/-\d+$/, "").replace(/-/g, " ") ?? "Stock video",
    }];
  });
}

const ALLOWED_HOSTS = ["images.pexels.com", "videos.pexels.com", "player.vimeo.com", "vod-progressive.akamaized.net"];

export async function importStock(workspaceId: string, item: StockItem, uploadedBy: string | null = null) {
  const host = new URL(item.downloadUrl).hostname;
  if (!ALLOWED_HOSTS.some((h) => host === h || host.endsWith(`.${h}`) || host.endsWith(".pexels.com"))) throw new StockError("Unexpected stock media host");
  const res = await fetch(item.downloadUrl, { signal: AbortSignal.timeout(120_000), redirect: "follow" });
  if (!res.ok) throw new StockError(`Could not download stock media (${res.status})`);
  const body = Buffer.from(await res.arrayBuffer());
  const mime = item.kind === "video" ? "video/mp4" : res.headers.get("content-type")?.split(";")[0] === "image/png" ? "image/png" : "image/jpeg";
  const asset = await storeAsset(workspaceId, body, {
    name: (item.alt || `Pexels ${item.kind} ${item.id}`).slice(0, 120),
    mime,
    origin: "stock",
    width: item.width,
    height: item.height,
    duration: item.duration ?? null,
    tags: ["stock", "pexels"],
    attribution: `${item.kind === "video" ? "Video" : "Photo"} by ${item.author} on Pexels`,
    uploadedBy,
  });
  await recordUsage(workspaceId, { provider: "pexels", model: "pexels", purpose: "stock_import", units: 1, costUsd: 0 });
  return asset;
}
