import { z } from "zod";
import { blobOf, fileNameFor, poll, readJson, request } from "../http";
import type { AdapterImpl } from "../types";

const schema = z.object({
  instanceUrl: z.url("Enter your instance URL, e.g. https://mastodon.social").transform((u) => u.replace(/\/+$/, "")),
  accessToken: z.string().trim().min(10, "Enter an access token"),
});

type Account = { acct: string; username: string; display_name: string };
type Media = { id: string; url: string | null };

export const mastodon: AdapterImpl<typeof schema> = {
  schema,
  async verify({ instanceUrl, accessToken }, signal) {
    const res = await request(`${instanceUrl}/api/v1/accounts/verify_credentials`, { headers: { Authorization: `Bearer ${accessToken}` }, signal });
    const account = await readJson<Account>(res, "Mastodon");
    return { handle: `@${account.username}@${new URL(instanceUrl).host}`, name: account.display_name || account.username };
  },
  async publish({ credentials: { instanceUrl, accessToken }, text, media, idempotencyKey, signal }) {
    const auth = { Authorization: `Bearer ${accessToken}` };
    const mediaIds: string[] = [];
    for (const item of media.slice(0, 4)) {
      const form = new FormData();
      form.append("file", blobOf(await item.bytes(), item.mime), fileNameFor(item));
      form.append("description", item.name);
      const res = await request(`${instanceUrl}/api/v2/media`, { method: "POST", headers: auth, body: form, signal, timeoutMs: 180_000 });
      const uploaded = await readJson<Media>(res, "Mastodon");
      if (!uploaded.url) {
        await poll(async () => {
          const check = await request(`${instanceUrl}/api/v1/media/${uploaded.id}`, { headers: auth, signal });
          if (check.status === 206) return null;
          const ready = await readJson<Media>(check, "Mastodon");
          return ready.url ? ready : null;
        }, { signal, what: "Mastodon media" });
      }
      mediaIds.push(uploaded.id);
    }
    const res = await request(`${instanceUrl}/api/v1/statuses`, {
      method: "POST",
      headers: { ...auth, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({ status: text, media_ids: mediaIds, visibility: "public" }),
      signal,
    });
    const status = await readJson<{ id: string; url: string }>(res, "Mastodon");
    return { externalId: status.id, url: status.url };
  },
};
