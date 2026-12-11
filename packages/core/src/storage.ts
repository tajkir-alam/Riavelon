import { createReadStream } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutBucketCorsCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { v2 as cloudinary, type UploadApiOptions } from "cloudinary";
import { SignJWT, jwtVerify } from "jose";
import { env } from "./env";
import { newId } from "./id";

export type StoredObject = {
  body: ReadableStream<Uint8Array>;
  size: number;
  contentType?: string;
  contentRange?: string;
};

export interface StorageDriver {
  put(key: string, body: Buffer | Uint8Array, contentType: string): Promise<void>;
  get(key: string, range?: { start: number; end?: number }): Promise<StoredObject>;
  getBuffer(key: string): Promise<Buffer>;
  size(key: string): Promise<number | null>;
  delete(key: string): Promise<void>;
  /** URL the browser can PUT the file body to directly. */
  uploadUrl(key: string, contentType: string): Promise<{ url: string; headers: Record<string, string> }>;
  /** Time-limited URL readable by third parties (e.g. Instagram). */
  publicUrl(key: string, expiresInSeconds?: number): Promise<string>;
  ensureReady(): Promise<void>;
}

export type StorageOrigin = "upload" | "stock" | "generated" | "render";
export type StorageKind = "image" | "video" | "audio";

const ORIGIN_FOLDER: Record<StorageOrigin, string> = { upload: "uploads", stock: "stock", generated: "generated", render: "renders" };
const KIND_FOLDER: Record<StorageKind, string> = { image: "images", video: "videos", audio: "audio" };
const segment = (value: string) => value.replace(/[^A-Za-z0-9_-]/g, "") || "unknown";

/**
 * Where a file lives, the same layout for every driver:
 *   workspaces/<workspaceId>/uploads/<userId>/<images|videos|audio>/<yyyy-mm>/<assetId>.<ext>
 *   workspaces/<workspaceId>/<stock|generated|renders>/<images|videos|audio>/<yyyy-mm>/<assetId>.<ext>
 * Workspace first: the workspace owns its files, teammates share them, and deleting one removes a single folder.
 */
export function storageKey(input: { workspaceId: string; origin: StorageOrigin; kind: StorageKind; ext: string; userId?: string | null; id?: string; date?: Date }) {
  const month = (input.date ?? new Date()).toISOString().slice(0, 7);
  const ext = input.ext.replace(/[^a-z0-9]/gi, "").toLowerCase() || "bin";
  const owner = input.origin === "upload" ? [ORIGIN_FOLDER.upload, segment(input.userId ?? "team")] : [ORIGIN_FOLDER[input.origin]];
  return ["workspaces", segment(input.workspaceId), ...owner, KIND_FOLDER[input.kind], month, `${segment(input.id ?? newId("obj"))}.${ext}`].join("/");
}

/** Accepts the current layout and the older <workspaceId>/<yyyy-mm>/<file> keys. */
export function assertKey(key: string) {
  if (!/^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+){1,6}\/[A-Za-z0-9_-]+\.[a-z0-9]+$/.test(key)) throw new Error(`Invalid storage key: ${key}`);
}

/** Upload target for drivers without presigned PUT URLs: the app receives the body and stores it. */
async function appUploadUrl(key: string, contentType: string) {
  const token = await signStorageToken(key, "put", 900);
  return { url: `${env().APP_URL}/api/storage/upload?token=${encodeURIComponent(token)}`, headers: { "Content-Type": contentType } };
}

class S3Driver implements StorageDriver {
  private client: S3Client;
  private publicClient: S3Client;
  private bucket: string;

  constructor() {
    const e = env();
    const base = {
      region: e.S3_REGION,
      forcePathStyle: e.S3_FORCE_PATH_STYLE,
      credentials: e.S3_ACCESS_KEY_ID && e.S3_SECRET_ACCESS_KEY ? { accessKeyId: e.S3_ACCESS_KEY_ID, secretAccessKey: e.S3_SECRET_ACCESS_KEY } : undefined,
      // Default checksums get baked into presigned PUT URLs for an empty body, so browser uploads fail with BadDigest.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    } as const;
    this.client = new S3Client({ ...base, endpoint: e.S3_ENDPOINT || undefined });
    this.publicClient = new S3Client({ ...base, endpoint: e.S3_PUBLIC_ENDPOINT || e.S3_ENDPOINT || undefined });
    this.bucket = e.S3_BUCKET;
  }

  async put(key: string, body: Buffer | Uint8Array, contentType: string) {
    assertKey(key);
    await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }));
  }

  async get(key: string, range?: { start: number; end?: number }): Promise<StoredObject> {
    assertKey(key);
    const res = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key, Range: range ? `bytes=${range.start}-${range.end ?? ""}` : undefined }),
    );
    if (!res.Body) throw new Error("Empty object body");
    return {
      body: res.Body.transformToWebStream() as ReadableStream<Uint8Array>,
      size: res.ContentLength ?? 0,
      contentType: res.ContentType,
      contentRange: res.ContentRange,
    };
  }

  async getBuffer(key: string) {
    assertKey(key);
    const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    if (!res.Body) throw new Error("Empty object body");
    return Buffer.from(await res.Body.transformToByteArray());
  }

  async size(key: string) {
    try {
      const res = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return res.ContentLength ?? null;
    } catch {
      return null;
    }
  }

  async delete(key: string) {
    assertKey(key);
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async uploadUrl(key: string, contentType: string) {
    assertKey(key);
    const url = await getSignedUrl(this.publicClient, new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: contentType }), { expiresIn: 900 });
    return { url, headers: { "Content-Type": contentType } };
  }

  async publicUrl(key: string, expiresInSeconds = 3600) {
    assertKey(key);
    return getSignedUrl(this.publicClient, new GetObjectCommand({ Bucket: this.bucket, Key: key }), { expiresIn: expiresInSeconds });
  }

  async allowOrigins(origins: string[]) {
    await this.client.send(
      new PutBucketCorsCommand({
        Bucket: this.bucket,
        CORSConfiguration: { CORSRules: [{ AllowedOrigins: origins, AllowedMethods: ["GET", "PUT", "HEAD"], AllowedHeaders: ["*"], ExposeHeaders: ["ETag"], MaxAgeSeconds: 3600 }] },
      }),
    );
  }

  async ensureReady() {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
    }
  }
}

const secretKey = () => new TextEncoder().encode(`riavelon-storage:${env().AUTH_SECRET}`);

export async function signStorageToken(key: string, action: "get" | "put", expiresInSeconds: number) {
  return new SignJWT({ key, action })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime(`${expiresInSeconds}s`)
    .sign(secretKey());
}

export async function verifyStorageToken(token: string, action: "get" | "put"): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    return payload.action === action && typeof payload.key === "string" ? payload.key : null;
  } catch {
    return null;
  }
}

class LocalDriver implements StorageDriver {
  private root = path.resolve(env().LOCAL_STORAGE_DIR, "objects");

  private resolve(key: string) {
    assertKey(key);
    const full = path.resolve(this.root, key);
    if (!full.startsWith(this.root + path.sep)) throw new Error("Invalid storage path");
    return full;
  }

  async put(key: string, body: Buffer | Uint8Array) {
    const full = this.resolve(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, body);
  }

  async get(key: string, range?: { start: number; end?: number }): Promise<StoredObject> {
    const full = this.resolve(key);
    const { size } = await stat(full);
    const end = range ? Math.min(range.end ?? size - 1, size - 1) : size - 1;
    const stream = createReadStream(full, range ? { start: range.start, end } : undefined);
    return {
      body: Readable.toWeb(stream) as ReadableStream<Uint8Array>,
      size: range ? end - range.start + 1 : size,
      contentRange: range ? `bytes ${range.start}-${end}/${size}` : undefined,
    };
  }

  getBuffer(key: string) {
    return readFile(this.resolve(key));
  }

  async size(key: string) {
    try {
      return (await stat(this.resolve(key))).size;
    } catch {
      return null;
    }
  }

  async delete(key: string) {
    await rm(this.resolve(key), { force: true });
  }

  uploadUrl(key: string, contentType: string) {
    return appUploadUrl(key, contentType);
  }

  async publicUrl(key: string, expiresInSeconds = 3600) {
    const token = await signStorageToken(key, "get", expiresInSeconds);
    return `${env().APP_URL}/api/storage/object?token=${encodeURIComponent(token)}`;
  }

  async ensureReady() {
    await mkdir(this.root, { recursive: true });
  }
}

const IMAGE_EXT = new Set(["png", "jpg", "jpeg", "webp", "gif"]);
const VIDEO_EXT = new Set(["mp4", "webm", "mov", "mp3", "m4a", "wav", "ogg"]);

/** Cloudinary keeps images, video+audio and other files ("raw") apart; image and video ids drop the extension. */
export function cloudinaryRef(key: string, folder: string) {
  const dot = key.lastIndexOf(".");
  const ext = key.slice(dot + 1);
  const resourceType = IMAGE_EXT.has(ext) ? "image" : VIDEO_EXT.has(ext) ? "video" : "raw";
  const publicId = `${folder}/${resourceType === "raw" ? key : key.slice(0, dot)}`;
  return { publicId, resourceType, format: resourceType === "raw" ? undefined : ext, assetFolder: `${folder}/${key.slice(0, key.lastIndexOf("/"))}` } as const;
}

/**
 * Cloudinary (has a free tier). Files are "authenticated": reachable only through URLs the app signs,
 * so nobody can list or guess another workspace's media. Browser uploads go through the app, like the local driver.
 */
class CloudinaryDriver implements StorageDriver {
  private folder = env().CLOUDINARY_FOLDER;

  constructor() {
    const e = env();
    cloudinary.config({ cloud_name: e.CLOUDINARY_CLOUD_NAME, api_key: e.CLOUDINARY_API_KEY, api_secret: e.CLOUDINARY_API_SECRET, secure: true });
  }

  private ref(key: string) {
    assertKey(key);
    return cloudinaryRef(key, this.folder);
  }

  private signedUrl(key: string) {
    const { publicId, resourceType, format } = this.ref(key);
    return cloudinary.url(publicId, { resource_type: resourceType, type: "authenticated", sign_url: true, secure: true, format });
  }

  private async request(key: string, headers?: Record<string, string>) {
    const res = await fetch(this.signedUrl(key), { headers });
    if (!res.ok) throw new Error(`Cloudinary returned ${res.status} for ${key}`);
    return res;
  }

  async put(key: string, body: Buffer | Uint8Array) {
    const { publicId, resourceType, assetFolder } = this.ref(key);
    const options: UploadApiOptions = { public_id: publicId, asset_folder: assetFolder, resource_type: resourceType, type: "authenticated", overwrite: true };
    await new Promise<void>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(options, (error) => (error ? reject(new Error(`Cloudinary upload failed: ${error.message}`)) : resolve()));
      stream.end(Buffer.from(body));
    });
  }

  async get(key: string, range?: { start: number; end?: number }): Promise<StoredObject> {
    const res = await this.request(key, range ? { Range: `bytes=${range.start}-${range.end ?? ""}` } : undefined);
    if (!res.body) throw new Error("Empty object body");
    return {
      body: res.body as ReadableStream<Uint8Array>,
      size: Number(res.headers.get("content-length") ?? 0),
      contentType: res.headers.get("content-type") ?? undefined,
      contentRange: res.headers.get("content-range") ?? undefined,
    };
  }

  async getBuffer(key: string) {
    return Buffer.from(await (await this.request(key)).arrayBuffer());
  }

  async size(key: string) {
    try {
      const res = await this.request(key, { Range: "bytes=0-0" });
      await res.body?.cancel();
      const total = res.headers.get("content-range")?.split("/")[1];
      return total ? Number(total) : Number(res.headers.get("content-length")) || null;
    } catch {
      return null;
    }
  }

  async delete(key: string) {
    const { publicId, resourceType } = this.ref(key);
    await cloudinary.uploader.destroy(publicId, { resource_type: resourceType, type: "authenticated", invalidate: true });
  }

  uploadUrl(key: string, contentType: string) {
    return appUploadUrl(key, contentType);
  }

  /** Signed Cloudinary URLs don't expire; they can't be guessed and stop working once the file is deleted. */
  async publicUrl(key: string) {
    return this.signedUrl(key);
  }

  async ensureReady() {
    await cloudinary.api.ping();
  }
}

const globalForStorage = globalThis as unknown as { __riavelonStorage?: StorageDriver };

/** Lets browsers on these origins upload to and read from the bucket directly (S3 driver only). */
export async function allowBrowserOrigins(origins: string[]) {
  const driver = storage();
  if (!(driver instanceof S3Driver)) throw new Error("Only the s3 storage driver uploads from the browser directly; nothing to configure.");
  await driver.allowOrigins(origins);
}

export function storage(): StorageDriver {
  const driver = env().STORAGE_DRIVER;
  globalForStorage.__riavelonStorage ??= driver === "s3" ? new S3Driver() : driver === "cloudinary" ? new CloudinaryDriver() : new LocalDriver();
  return globalForStorage.__riavelonStorage;
}

export const EXT_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/ogg": "ogg",
  "audio/webm": "weba",
};

const MB = 1024 * 1024;

/** Largest file per kind in bytes, from MAX_*_UPLOAD_MB. */
export function uploadLimits(): Record<StorageKind, number> {
  const e = env();
  const bytes = (mb: number) => Math.floor(mb * MB);
  return { image: bytes(e.MAX_IMAGE_UPLOAD_MB), video: bytes(e.MAX_VIDEO_UPLOAD_MB), audio: bytes(e.MAX_AUDIO_UPLOAD_MB) };
}

export const formatMb = (bytes: number) => (bytes < MB ? `${Math.round(bytes / 1024)} KB` : `${Number((bytes / MB).toFixed(1))} MB`);

export class FileTooLargeError extends Error {}

const KIND_LABEL: Record<StorageKind, string> = { image: "Images", video: "Videos", audio: "Audio files" };

export function assertWithinLimit(kind: StorageKind, size: number, name?: string) {
  const limit = uploadLimits()[kind];
  if (size > limit) throw new FileTooLargeError(`${name ? `“${name}”` : "This file"} is ${formatMb(size)}. ${KIND_LABEL[kind]} can be up to ${formatMb(limit)}.`);
}
