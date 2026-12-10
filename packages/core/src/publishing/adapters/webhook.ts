import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { failure, request } from "../http";
import type { AdapterImpl } from "../types";

const schema = z.object({
  url: z.url("Enter the endpoint URL").refine((u) => u.startsWith("https://") || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(u), "Use an https:// endpoint"),
  secret: z.string().trim().min(16, "Use a signing secret of at least 16 characters"),
});

export function signWebhook(secret: string, body: string, timestamp = Math.floor(Date.now() / 1000)) {
  const digest = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return `t=${timestamp},v1=${digest}`;
}

/** For receivers written in TypeScript; rejects signatures older than `toleranceSeconds`. */
export function verifyWebhookSignature(secret: string, body: string, header: string, toleranceSeconds = 300, now = Math.floor(Date.now() / 1000)) {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=", 2) as [string, string]));
  const timestamp = Number(parts.t);
  if (!Number.isFinite(timestamp) || !parts.v1 || Math.abs(now - timestamp) > toleranceSeconds) return false;
  const expected = Buffer.from(signWebhook(secret, body, timestamp).split("v1=")[1], "hex");
  const given = Buffer.from(parts.v1, "hex");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

async function send(url: string, secret: string, event: string, payload: Record<string, unknown>, idempotencyKey: string, signal?: AbortSignal) {
  const body = JSON.stringify({ event, ...payload, sentAt: new Date().toISOString() });
  const res = await request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "Riavelon-Webhooks/1.0", "X-Riavelon-Event": event, "X-Riavelon-Signature": signWebhook(secret, body), "Idempotency-Key": idempotencyKey },
    body,
    signal,
    timeoutMs: 30_000,
  });
  if (!res.ok) throw await failure(res, "Your webhook");
  return res;
}

export const webhook: AdapterImpl<typeof schema> = {
  schema,
  async verify({ url, secret }, signal) {
    await send(url, secret, "ping", {}, `ping-${Date.now()}`, signal);
    return { handle: new URL(url).host, name: new URL(url).host };
  },
  async publish({ credentials: { url, secret }, text, media, platform, post, idempotencyKey, signal }) {
    const files = await Promise.all(media.map(async (m) => ({ url: await m.url(), mime: m.mime, kind: m.kind, name: m.name, width: m.width, height: m.height, duration: m.duration, size: m.size })));
    const res = await send(url, secret, "post.publish", { post: { id: post.id, title: post.title, platform, text, hashtags: post.hashtags }, media: files }, idempotencyKey, signal);
    const reply = (await res.json().catch(() => ({}))) as { url?: unknown; id?: unknown };
    return { url: typeof reply.url === "string" && /^https?:\/\//.test(reply.url) ? reply.url : undefined, externalId: typeof reply.id === "string" ? reply.id : undefined };
  },
};
