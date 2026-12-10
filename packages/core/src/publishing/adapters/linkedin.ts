import { z } from "zod";
import { failure, poll, PublishError, readJson, request } from "../http";
import type { AdapterImpl, PublishMedia } from "../types";

const schema = z.object({
  accessToken: z.string().trim().min(20, "Enter an access token"),
  authorUrn: z.string().trim().regex(/^urn:li:(person|organization):[\w-]+$/, "Use urn:li:person:<id> or urn:li:organization:<id>"),
  apiVersion: z.string().trim().regex(/^(\d{6})?$/, "Use YYYYMM, e.g. 202609").optional().default(""),
});
type Creds = z.infer<typeof schema>;

const DEFAULT_VERSION = "202609";
const API = "https://api.linkedin.com/rest";

const headers = (c: Creds, json = true) => ({
  Authorization: `Bearer ${c.accessToken}`,
  "LinkedIn-Version": c.apiVersion || DEFAULT_VERSION,
  "X-Restli-Protocol-Version": "2.0.0",
  ...(json ? { "Content-Type": "application/json" } : {}),
});

/** LinkedIn's "little text" format treats these characters as markup, so they must be escaped. */
export function escapeCommentary(text: string) {
  return text.replace(/(?<![\p{L}\p{N}_])#([\p{L}\p{N}_]*\p{L}[\p{L}\p{N}_]*)|[\\|{}@[\]()<>#*_~]/gu, (match, tag?: string) => (tag ? `{hashtag|\\#|${tag}}` : `\\${match}`));
}

async function uploadImage(c: Creds, item: PublishMedia, signal?: AbortSignal) {
  const init = await readJson<{ value: { uploadUrl: string; image: string } }>(
    await request(`${API}/images?action=initializeUpload`, { method: "POST", headers: headers(c), body: JSON.stringify({ initializeUploadRequest: { owner: c.authorUrn } }), signal }),
    "LinkedIn",
  );
  const put = await request(init.value.uploadUrl, { method: "PUT", headers: { Authorization: `Bearer ${c.accessToken}`, "Content-Type": item.mime }, body: new Uint8Array(await item.bytes()), signal, timeoutMs: 180_000 });
  if (!put.ok) throw await failure(put, "LinkedIn upload");
  return init.value.image;
}

async function uploadVideo(c: Creds, item: PublishMedia, signal?: AbortSignal) {
  const bytes = await item.bytes();
  const init = await readJson<{ value: { video: string; uploadToken: string; uploadInstructions: { uploadUrl: string; firstByte: number; lastByte: number }[] } }>(
    await request(`${API}/videos?action=initializeUpload`, {
      method: "POST",
      headers: headers(c),
      body: JSON.stringify({ initializeUploadRequest: { owner: c.authorUrn, fileSizeBytes: bytes.length, uploadCaptions: false, uploadThumbnail: false } }),
      signal,
    }),
    "LinkedIn",
  );
  const etags: string[] = [];
  for (const part of init.value.uploadInstructions) {
    const chunk = new Uint8Array(bytes.subarray(part.firstByte, part.lastByte + 1));
    const res = await request(part.uploadUrl, { method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body: chunk, signal, timeoutMs: 300_000 });
    if (!res.ok) throw await failure(res, "LinkedIn upload");
    etags.push(res.headers.get("etag") ?? "");
  }
  const fin = await request(`${API}/videos?action=finalizeUpload`, {
    method: "POST",
    headers: headers(c),
    body: JSON.stringify({ finalizeUploadRequest: { video: init.value.video, uploadToken: init.value.uploadToken, uploadedPartIds: etags } }),
    signal,
  });
  if (!fin.ok) throw await failure(fin, "LinkedIn");
  await poll(async () => {
    const status = await readJson<{ status: string }>(await request(`${API}/videos/${encodeURIComponent(init.value.video)}`, { headers: headers(c, false), signal }), "LinkedIn");
    if (status.status === "PROCESSING_FAILED") throw new PublishError("LinkedIn couldn't process the video. Try an MP4 (H.264/AAC) render.");
    return status.status === "AVAILABLE" ? true : null;
  }, { signal, what: "LinkedIn video", intervalMs: 5000, timeoutMs: 600_000 });
  return init.value.video;
}

export const linkedin: AdapterImpl<typeof schema> = {
  schema,
  async verify(c, signal) {
    const [, kind, id] = c.authorUrn.split(":").slice(1);
    if (kind === "organization") {
      const org = await readJson<{ localizedName: string; vanityName?: string }>(await request(`${API}/organizations/${id}`, { headers: headers(c, false), signal }), "LinkedIn");
      return { handle: org.vanityName ?? org.localizedName, name: org.localizedName };
    }
    const me = await readJson<{ sub: string; name: string }>(await request("https://api.linkedin.com/v2/userinfo", { headers: { Authorization: `Bearer ${c.accessToken}` }, signal }), "LinkedIn");
    if (me.sub && me.sub !== id) throw new PublishError(`This token belongs to urn:li:person:${me.sub}, not ${c.authorUrn}.`);
    return { handle: me.name, name: me.name };
  },
  async publish({ credentials: c, text, media, signal }) {
    const videos = media.filter((m) => m.kind === "video");
    if (videos.length > 0 && media.length > 1) throw new PublishError("LinkedIn posts take either one video or up to 9 images, not both.");

    let content: Record<string, unknown> | undefined;
    if (videos.length) {
      content = { media: { id: await uploadVideo(c, videos[0], signal) } };
    } else if (media.length === 1) {
      content = { media: { id: await uploadImage(c, media[0], signal), altText: media[0].name } };
    } else if (media.length > 1) {
      const images = [];
      for (const item of media.slice(0, 9)) images.push({ id: await uploadImage(c, item, signal), altText: item.name });
      content = { multiImage: { images } };
    }

    const res = await request(`${API}/posts`, {
      method: "POST",
      headers: headers(c),
      body: JSON.stringify({
        author: c.authorUrn,
        commentary: escapeCommentary(text),
        visibility: "PUBLIC",
        distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
        lifecycleState: "PUBLISHED",
        isReshareDisabledByAuthor: false,
        ...(content ? { content } : {}),
      }),
      signal,
    });
    if (!res.ok) throw await failure(res, "LinkedIn");
    const urn = res.headers.get("x-restli-id") ?? "";
    return { externalId: urn, url: urn ? `https://www.linkedin.com/feed/update/${urn}` : undefined };
  },
};
