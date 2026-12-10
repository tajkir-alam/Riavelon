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
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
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

export function storageKey(workspaceId: string, ext: string, id = newId("obj")) {
  const month = new Date().toISOString().slice(0, 7);
  const cleanExt = ext.replace(/[^a-z0-9]/gi, "").toLowerCase() || "bin";
  return `${workspaceId}/${month}/${id}.${cleanExt}`;
}

function assertKey(key: string) {
  if (!/^[A-Za-z0-9_-]+\/\d{4}-\d{2}\/[A-Za-z0-9_.-]+$/.test(key)) throw new Error(`Invalid storage key: ${key}`);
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
    };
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

  async uploadUrl(key: string, contentType: string) {
    const token = await signStorageToken(key, "put", 900);
    return { url: `${env().APP_URL}/api/storage/upload?token=${encodeURIComponent(token)}`, headers: { "Content-Type": contentType } };
  }

  async publicUrl(key: string, expiresInSeconds = 3600) {
    const token = await signStorageToken(key, "get", expiresInSeconds);
    return `${env().APP_URL}/api/storage/object?token=${encodeURIComponent(token)}`;
  }

  async ensureReady() {
    await mkdir(this.root, { recursive: true });
  }
}

const globalForStorage = globalThis as unknown as { __riavelonStorage?: StorageDriver };

export function storage(): StorageDriver {
  globalForStorage.__riavelonStorage ??= env().STORAGE_DRIVER === "s3" ? new S3Driver() : new LocalDriver();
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

export const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;
