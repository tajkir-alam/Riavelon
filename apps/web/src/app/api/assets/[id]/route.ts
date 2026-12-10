import { getAsset } from "@riavelon/core/repos/assets";
import { storage } from "@riavelon/core/storage";
import { resolveAssetReader } from "@/server/asset-access";

function parseRange(header: string | null, size: number) {
  const match = header?.match(/^bytes=(\d*)-(\d*)$/);
  if (!match) return undefined;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end && start < size ? { start, end } : undefined;
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const workspaceId = await resolveAssetReader(request);
  if (!workspaceId) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  const asset = await getAsset(workspaceId, id);
  if (!asset || asset.status !== "ready") return new Response("Not found", { status: 404 });

  const range = parseRange(request.headers.get("range"), asset.size);
  const object = await storage().get(asset.storageKey, range);
  const download = new URL(request.url).searchParams.has("download");
  const headers = new Headers({
    "Content-Type": asset.mime,
    "Content-Length": String(object.size),
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${encodeURIComponent(asset.name)}"`,
  });
  if (range) headers.set("Content-Range", object.contentRange ?? `bytes ${range.start}-${range.end}/${asset.size}`);
  return new Response(object.body, { status: range ? 206 : 200, headers });
}
