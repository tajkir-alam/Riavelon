import { storage, verifyStorageToken } from "@riavelon/core/storage";

/** Time-limited public read for the local storage driver (used by social platforms fetching media). S3 and Cloudinary sign their own URLs. */
export async function GET(request: Request) {
  const key = await verifyStorageToken(new URL(request.url).searchParams.get("token") ?? "", "get");
  if (!key) return new Response("Invalid or expired link", { status: 403 });
  const object = await storage().get(key);
  return new Response(object.body, { headers: { "Content-Length": String(object.size), "Cache-Control": "public, max-age=600" } });
}
