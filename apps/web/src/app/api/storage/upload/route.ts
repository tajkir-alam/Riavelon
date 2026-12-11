import { storage, uploadLimits, verifyStorageToken } from "@riavelon/core/storage";

/** Upload target for the local and Cloudinary drivers (S3 uses presigned URLs instead). */
export async function PUT(request: Request) {
  const key = await verifyStorageToken(new URL(request.url).searchParams.get("token") ?? "", "put");
  if (!key) return new Response("Invalid or expired upload token", { status: 403 });
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > Math.max(...Object.values(uploadLimits()))) return new Response("Too large", { status: 413 });
  const body = Buffer.from(await request.arrayBuffer());
  await storage().put(key, body, request.headers.get("content-type") ?? "application/octet-stream");
  return new Response(null, { status: 204 });
}
