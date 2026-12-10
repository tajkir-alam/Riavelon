import { z } from "zod";
import { blobOf, fileNameFor, poll, PublishError, readJson, request } from "../http";
import type { AdapterImpl, PublishMedia } from "../types";

const GRAPH_VERSION = "v23.0";
const FB = `https://graph.facebook.com/${GRAPH_VERSION}`;
const FB_VIDEO = `https://graph-video.facebook.com/${GRAPH_VERSION}`;
const THREADS = "https://graph.threads.net/v1.0";

type Params = Record<string, string | number | boolean | undefined>;

function form(params: Params) {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined) body.set(k, String(v));
  return body;
}

async function graphGet<T>(base: string, path: string, params: Params, service: string, signal?: AbortSignal) {
  return readJson<T>(await request(`${base}/${path}?${form(params)}`, { signal }), service);
}

async function graphPost<T>(base: string, path: string, params: Params, service: string, signal?: AbortSignal) {
  return readJson<T>(await request(`${base}/${path}`, { method: "POST", body: form(params), signal, timeoutMs: 180_000 }), service);
}

/* ───────────────────────── Facebook Page ───────────────────────── */

const fbSchema = z.object({
  pageId: z.string().trim().regex(/^\d+$/, "The Page ID is numeric"),
  pageToken: z.string().trim().min(20, "Enter a Page access token"),
});

async function fbUploadPhoto(c: z.infer<typeof fbSchema>, item: PublishMedia, extra: Params, signal?: AbortSignal) {
  const body = new FormData();
  body.append("access_token", c.pageToken);
  body.append("source", blobOf(await item.bytes(), item.mime), fileNameFor(item));
  for (const [k, v] of Object.entries(extra)) if (v !== undefined) body.append(k, String(v));
  return readJson<{ id: string; post_id?: string }>(await request(`${FB}/${c.pageId}/photos`, { method: "POST", body, signal, timeoutMs: 180_000 }), "Facebook");
}

export const facebook: AdapterImpl<typeof fbSchema> = {
  schema: fbSchema,
  async verify(c, signal) {
    const page = await graphGet<{ name: string; username?: string }>(FB, c.pageId, { fields: "name,username", access_token: c.pageToken }, "Facebook", signal);
    return { handle: page.username ? `@${page.username}` : page.name, name: page.name };
  },
  async publish({ credentials: c, text, media, signal }) {
    const videos = media.filter((m) => m.kind === "video");
    if (videos.length > 0 && media.length > 1) throw new PublishError("Facebook posts take one video or several photos, not both.");

    if (videos.length) {
      const item = videos[0];
      const body = new FormData();
      body.append("access_token", c.pageToken);
      body.append("description", text);
      body.append("source", blobOf(await item.bytes(), item.mime), fileNameFor(item));
      const video = await readJson<{ id: string }>(await request(`${FB_VIDEO}/${c.pageId}/videos`, { method: "POST", body, signal, timeoutMs: 600_000 }), "Facebook");
      return { externalId: video.id, url: `https://www.facebook.com/${c.pageId}/videos/${video.id}` };
    }
    if (media.length === 1) {
      const photo = await fbUploadPhoto(c, media[0], { message: text }, signal);
      const id = photo.post_id ?? photo.id;
      return { externalId: id, url: `https://www.facebook.com/${id}` };
    }
    const attached: Params = {};
    for (const [i, item] of media.slice(0, 10).entries()) {
      const photo = await fbUploadPhoto(c, item, { published: false }, signal);
      attached[`attached_media[${i}]`] = JSON.stringify({ media_fbid: photo.id });
    }
    const post = await graphPost<{ id: string }>(FB, `${c.pageId}/feed`, { message: text, ...attached, access_token: c.pageToken }, "Facebook", signal);
    return { externalId: post.id, url: `https://www.facebook.com/${post.id}` };
  },
};

/* ───────────────────────── Instagram ───────────────────────── */

const igSchema = z.object({
  accountId: z.string().trim().regex(/^\d+$/, "The Instagram account ID is numeric"),
  accessToken: z.string().trim().min(20, "Enter an access token"),
});

type Container = { id: string };

async function waitForContainer(base: string, id: string, token: string, service: string, signal?: AbortSignal) {
  await poll(async () => {
    const field = base === THREADS ? "status,error_message" : "status_code,status";
    const res = await graphGet<{ status_code?: string; status?: string; error_message?: string }>(base, id, { fields: field, access_token: token }, service, signal);
    const state = res.status_code ?? res.status;
    if (state === "ERROR" || state === "EXPIRED") throw new PublishError(`${service} couldn't process the media${res.error_message ? `: ${res.error_message}` : res.status ? `: ${res.status}` : "."}`);
    return state === "FINISHED" || state === "PUBLISHED" ? true : null;
  }, { signal, what: `${service} media`, intervalMs: 4000, timeoutMs: 600_000 });
}

export const instagram: AdapterImpl<typeof igSchema> = {
  schema: igSchema,
  async verify(c, signal) {
    const account = await graphGet<{ username: string; name?: string }>(FB, c.accountId, { fields: "username,name", access_token: c.accessToken }, "Instagram", signal);
    return { handle: `@${account.username}`, name: account.name ?? account.username };
  },
  async publish({ credentials: c, text, media, signal }) {
    if (media.length === 0) throw new PublishError("Instagram needs at least one image or video.");
    const bad = media.find((m) => m.kind === "image" && m.mime !== "image/jpeg");
    if (bad) throw new PublishError(`Instagram only accepts JPEG images; “${bad.name}” is ${bad.mime.replace("image/", "").toUpperCase()}. Export it as JPEG.`);
    const items = media.slice(0, 10);
    const token = c.accessToken;

    const containerFor = async (item: PublishMedia, carousel: boolean) => {
      const params: Params = item.kind === "video"
        ? { media_type: carousel ? "VIDEO" : "REELS", video_url: await item.url(), share_to_feed: carousel ? undefined : true }
        : { image_url: await item.url() };
      const created = await graphPost<Container>(FB, `${c.accountId}/media`, { ...params, ...(carousel ? { is_carousel_item: true } : { caption: text }), access_token: token }, "Instagram", signal);
      if (item.kind === "video" || !carousel) await waitForContainer(FB, created.id, token, "Instagram", signal);
      return created.id;
    };

    let creationId: string;
    if (items.length === 1) {
      creationId = await containerFor(items[0], false);
    } else {
      const children = [];
      for (const item of items) children.push(await containerFor(item, true));
      const carousel = await graphPost<Container>(FB, `${c.accountId}/media`, { media_type: "CAROUSEL", children: children.join(","), caption: text, access_token: token }, "Instagram", signal);
      await waitForContainer(FB, carousel.id, token, "Instagram", signal);
      creationId = carousel.id;
    }
    const published = await graphPost<{ id: string }>(FB, `${c.accountId}/media_publish`, { creation_id: creationId, access_token: token }, "Instagram", signal);
    const info = await graphGet<{ permalink?: string }>(FB, published.id, { fields: "permalink", access_token: token }, "Instagram", signal).catch(() => ({ permalink: undefined }));
    return { externalId: published.id, url: info.permalink };
  },
};

/* ───────────────────────── Threads ───────────────────────── */

const threadsSchema = z.object({
  userId: z.string().trim().regex(/^\d+$/, "The Threads user ID is numeric"),
  accessToken: z.string().trim().min(20, "Enter an access token"),
});

export const threads: AdapterImpl<typeof threadsSchema> = {
  schema: threadsSchema,
  async verify(c, signal) {
    const me = await graphGet<{ id: string; username: string; name?: string }>(THREADS, "me", { fields: "id,username,name", access_token: c.accessToken }, "Threads", signal);
    if (me.id !== c.userId) throw new PublishError(`This token belongs to Threads user ${me.id}, not ${c.userId}.`);
    return { handle: `@${me.username}`, name: me.name ?? me.username };
  },
  async publish({ credentials: c, text, media, signal }) {
    const token = c.accessToken;
    const items = media.slice(0, 10);

    const container = async (item: PublishMedia | null, carouselItem: boolean) => {
      const params: Params = !item
        ? { media_type: "TEXT", text }
        : item.kind === "video"
          ? { media_type: "VIDEO", video_url: await item.url() }
          : { media_type: "IMAGE", image_url: await item.url() };
      const created = await graphPost<Container>(THREADS, `${c.userId}/threads`, { ...params, ...(carouselItem ? { is_carousel_item: true } : item ? { text } : {}), access_token: token }, "Threads", signal);
      if (item) await waitForContainer(THREADS, created.id, token, "Threads", signal);
      return created.id;
    };

    let creationId: string;
    if (items.length <= 1) {
      creationId = await container(items[0] ?? null, false);
    } else {
      const children = [];
      for (const item of items) children.push(await container(item, true));
      const carousel = await graphPost<Container>(THREADS, `${c.userId}/threads`, { media_type: "CAROUSEL", children: children.join(","), text, access_token: token }, "Threads", signal);
      await waitForContainer(THREADS, carousel.id, token, "Threads", signal);
      creationId = carousel.id;
    }
    const published = await graphPost<{ id: string }>(THREADS, `${c.userId}/threads_publish`, { creation_id: creationId, access_token: token }, "Threads", signal);
    const info = await graphGet<{ permalink?: string }>(THREADS, published.id, { fields: "permalink", access_token: token }, "Threads", signal).catch(() => ({ permalink: undefined }));
    return { externalId: published.id, url: info.permalink };
  },
};
