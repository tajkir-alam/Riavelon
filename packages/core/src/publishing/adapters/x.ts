import { createHmac, randomBytes } from "node:crypto";
import { z } from "zod";
import { blobOf, PublishError, readJson, request, sleep } from "../http";
import type { AdapterImpl, PublishMedia } from "../types";

const schema = z.object({
  apiKey: z.string().trim().min(10, "Enter the API key"),
  apiSecret: z.string().trim().min(10, "Enter the API key secret"),
  accessToken: z.string().trim().regex(/^\d+-\w+$/, "The access token looks like 12345-abcDEF…"),
  accessSecret: z.string().trim().min(10, "Enter the access token secret"),
});
type Creds = z.infer<typeof schema>;

const API = "https://api.x.com/2";
const CHUNK_BYTES = 4 * 1024 * 1024;

const pct = (value: string) => encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export type OAuthInput = {
  method: string;
  url: string;
  params?: Record<string, string>;
  consumerKey: string;
  consumerSecret: string;
  token: string;
  tokenSecret: string;
  nonce?: string;
  timestamp?: number;
};

/** OAuth 1.0a HMAC-SHA1 signature (RFC 5849). JSON and multipart bodies are not part of the base string. */
export function oauthSignature(input: OAuthInput & { nonce: string; timestamp: number }) {
  const url = new URL(input.url);
  const params: [string, string][] = [
    ...Array.from(url.searchParams.entries()),
    ...Object.entries(input.params ?? {}),
    ["oauth_consumer_key", input.consumerKey],
    ["oauth_nonce", input.nonce],
    ["oauth_signature_method", "HMAC-SHA1"],
    ["oauth_timestamp", String(input.timestamp)],
    ["oauth_token", input.token],
    ["oauth_version", "1.0"],
  ];
  const normalized = params
    .map(([k, v]) => [pct(k), pct(v)] as const)
    .sort(([ak, av], [bk, bv]) => (ak === bk ? (av < bv ? -1 : 1) : ak < bk ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const base = [input.method.toUpperCase(), pct(`${url.origin}${url.pathname}`), pct(normalized)].join("&");
  return createHmac("sha1", `${pct(input.consumerSecret)}&${pct(input.tokenSecret)}`).update(base).digest("base64");
}

export function oauthHeader(input: OAuthInput) {
  const nonce = input.nonce ?? randomBytes(16).toString("hex");
  const timestamp = input.timestamp ?? Math.floor(Date.now() / 1000);
  const signature = oauthSignature({ ...input, nonce, timestamp });
  const fields: Record<string, string> = {
    oauth_consumer_key: input.consumerKey,
    oauth_nonce: nonce,
    oauth_signature: signature,
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: String(timestamp),
    oauth_token: input.token,
    oauth_version: "1.0",
  };
  return `OAuth ${Object.entries(fields).map(([k, v]) => `${pct(k)}="${pct(v)}"`).join(", ")}`;
}

function signed(c: Creds, method: string, url: string) {
  return oauthHeader({ method, url, consumerKey: c.apiKey, consumerSecret: c.apiSecret, token: c.accessToken, tokenSecret: c.accessSecret });
}

type ProcessingInfo = { state: "pending" | "in_progress" | "succeeded" | "failed"; check_after_secs?: number; error?: { message?: string } };
type MediaResponse = { data: { id: string; processing_info?: ProcessingInfo } };

async function uploadMedia(c: Creds, item: PublishMedia, signal?: AbortSignal): Promise<string> {
  const bytes = await item.bytes();
  const category = item.kind === "video" ? "tweet_video" : item.mime === "image/gif" ? "tweet_gif" : "tweet_image";

  const initUrl = `${API}/media/upload/initialize`;
  const init = await readJson<MediaResponse>(
    await request(initUrl, { method: "POST", headers: { Authorization: signed(c, "POST", initUrl), "Content-Type": "application/json" }, body: JSON.stringify({ media_type: item.mime, total_bytes: bytes.length, media_category: category }), signal }),
    "X",
  );
  const id = init.data.id;

  for (let index = 0, offset = 0; offset < bytes.length; index += 1, offset += CHUNK_BYTES) {
    const appendUrl = `${API}/media/upload/${id}/append`;
    const body = new FormData();
    body.append("segment_index", String(index));
    body.append("media", blobOf(bytes.subarray(offset, offset + CHUNK_BYTES), "application/octet-stream"));
    const res = await request(appendUrl, { method: "POST", headers: { Authorization: signed(c, "POST", appendUrl) }, body, signal, timeoutMs: 180_000 });
    if (!res.ok) await readJson(res, "X");
  }

  const finalizeUrl = `${API}/media/upload/${id}/finalize`;
  let info = (await readJson<MediaResponse>(await request(finalizeUrl, { method: "POST", headers: { Authorization: signed(c, "POST", finalizeUrl) }, signal }), "X")).data.processing_info;

  const deadline = Date.now() + 600_000;
  while (info && info.state !== "succeeded") {
    if (info.state === "failed") throw new PublishError(`X couldn't process “${item.name}”${info.error?.message ? `: ${info.error.message}` : "."}`);
    if (Date.now() > deadline) throw new PublishError("X took too long to process the video.", true);
    await sleep(Math.max(1, info.check_after_secs ?? 2) * 1000, signal);
    const statusUrl = `${API}/media/upload?command=STATUS&media_id=${id}`;
    info = (await readJson<MediaResponse>(await request(statusUrl, { headers: { Authorization: signed(c, "GET", statusUrl) }, signal }), "X")).data.processing_info;
  }
  return id;
}

export const x: AdapterImpl<typeof schema> = {
  schema,
  async verify(c, signal) {
    const url = `${API}/users/me`;
    const me = await readJson<{ data: { username: string; name: string } }>(await request(url, { headers: { Authorization: signed(c, "GET", url) }, signal }), "X");
    return { handle: `@${me.data.username}`, name: me.data.name };
  },
  async publish({ credentials: c, text, media, handle, signal }) {
    const videos = media.filter((m) => m.kind === "video");
    if (videos.length > 0 && media.length > 1) throw new PublishError("X posts take one video or up to four images, not both.");
    const mediaIds: string[] = [];
    for (const item of media.slice(0, 4)) mediaIds.push(await uploadMedia(c, item, signal));

    const url = `${API}/tweets`;
    const res = await request(url, {
      method: "POST",
      headers: { Authorization: signed(c, "POST", url), "Content-Type": "application/json" },
      body: JSON.stringify({ text, ...(mediaIds.length ? { media: { media_ids: mediaIds } } : {}) }),
      signal,
    });
    const { data } = await readJson<{ data: { id: string } }>(res, "X");
    const user = handle.replace(/^@/, "") || "i";
    return { externalId: data.id, url: `https://x.com/${user}/status/${data.id}` };
  },
};
