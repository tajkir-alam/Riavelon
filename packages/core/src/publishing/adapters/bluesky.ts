import { z } from "zod";
import { PublishError, readJson, request } from "../http";
import { HASHTAG_RE, URL_RE } from "../text";
import type { AdapterImpl } from "../types";

const schema = z.object({
  identifier: z.string().trim().min(3, "Enter your Bluesky handle or email"),
  appPassword: z.string().trim().min(8, "Enter an app password"),
  service: z.string().trim().optional().default(""),
});
type Creds = z.infer<typeof schema>;

type Session = { accessJwt: string; did: string; handle: string };
type Facet = { index: { byteStart: number; byteEnd: number }; features: Record<string, string>[] };

const MAX_IMAGE_BYTES = 1_000_000;
const encoder = new TextEncoder();
const byteOffset = (text: string, charIndex: number) => encoder.encode(text.slice(0, charIndex)).length;

/** Rich-text facets (UTF-8 byte ranges) for links and hashtags; mentions need DID resolution, see `resolveMentions`. */
export function buildFacets(text: string): Facet[] {
  const facets: Facet[] = [];
  for (const m of text.matchAll(URL_RE)) {
    const start = m.index;
    facets.push({ index: { byteStart: byteOffset(text, start), byteEnd: byteOffset(text, start + m[0].length) }, features: [{ $type: "app.bsky.richtext.facet#link", uri: m[0] }] });
  }
  for (const m of text.matchAll(HASHTAG_RE)) {
    const start = m.index + m[1].length;
    const tag = m[2];
    if (tag.length > 64) continue;
    facets.push({ index: { byteStart: byteOffset(text, start), byteEnd: byteOffset(text, start + tag.length + 1) }, features: [{ $type: "app.bsky.richtext.facet#tag", tag }] });
  }
  return facets.sort((a, b) => a.index.byteStart - b.index.byteStart);
}

const MENTION_HANDLE_RE = /(^|[\s(])@([a-z0-9][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)+)/gi;

async function resolveMentions(base: string, text: string, signal?: AbortSignal): Promise<Facet[]> {
  const facets: Facet[] = [];
  for (const m of text.matchAll(MENTION_HANDLE_RE)) {
    const start = m.index + m[1].length;
    const res = await request(`${base}/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(m[2])}`, { signal, timeoutMs: 10_000 }).catch(() => null);
    if (!res?.ok) continue;
    const { did } = (await res.json()) as { did?: string };
    if (did) facets.push({ index: { byteStart: byteOffset(text, start), byteEnd: byteOffset(text, start + m[2].length + 1) }, features: [{ $type: "app.bsky.richtext.facet#mention", did }] });
  }
  return facets;
}

const serviceOf = (c: Creds) => (c.service || "https://bsky.social").replace(/\/+$/, "");

async function createSession(c: Creds, signal?: AbortSignal): Promise<Session> {
  const res = await request(`${serviceOf(c)}/xrpc/com.atproto.server.createSession`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: c.identifier.replace(/^@/, ""), password: c.appPassword }),
    signal,
  });
  return readJson<Session>(res, "Bluesky");
}

export const bluesky: AdapterImpl<typeof schema> = {
  schema,
  async verify(c, signal) {
    const session = await createSession(c, signal);
    return { handle: `@${session.handle}`, name: session.handle };
  },
  async publish({ credentials, text, media, signal }) {
    if (media.some((m) => m.kind === "video")) throw new PublishError("Bluesky posts from Riavelon support images only. Remove the video or use another channel.");
    const base = serviceOf(credentials);
    const session = await createSession(credentials, signal);
    const auth = { Authorization: `Bearer ${session.accessJwt}` };

    const images = [];
    for (const item of media.slice(0, 4)) {
      if (item.size > MAX_IMAGE_BYTES) throw new PublishError(`“${item.name}” is ${(item.size / 1e6).toFixed(1)} MB; Bluesky accepts images up to 1 MB.`);
      const res = await request(`${base}/xrpc/com.atproto.repo.uploadBlob`, { method: "POST", headers: { ...auth, "Content-Type": item.mime }, body: new Uint8Array(await item.bytes()), signal });
      const { blob } = await readJson<{ blob: unknown }>(res, "Bluesky");
      images.push({ alt: item.name, image: blob, ...(item.width && item.height ? { aspectRatio: { width: item.width, height: item.height } } : {}) });
    }

    const facets = [...buildFacets(text), ...(await resolveMentions(base, text, signal))].sort((a, b) => a.index.byteStart - b.index.byteStart);
    const record = {
      $type: "app.bsky.feed.post",
      text,
      createdAt: new Date().toISOString(),
      ...(facets.length ? { facets } : {}),
      ...(images.length ? { embed: { $type: "app.bsky.embed.images", images } } : {}),
    };
    const res = await request(`${base}/xrpc/com.atproto.repo.createRecord`, {
      method: "POST",
      headers: { ...auth, "Content-Type": "application/json" },
      body: JSON.stringify({ repo: session.did, collection: "app.bsky.feed.post", record }),
      signal,
    });
    const { uri } = await readJson<{ uri: string; cid: string }>(res, "Bluesky");
    const rkey = uri.split("/").pop();
    return { externalId: uri, url: `https://bsky.app/profile/${session.handle}/post/${rkey}` };
  },
};
