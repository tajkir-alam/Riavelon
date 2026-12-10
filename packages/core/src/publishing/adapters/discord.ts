import { z } from "zod";
import { blobOf, fileNameFor, PublishError, readJson, request } from "../http";
import type { AdapterImpl } from "../types";

const schema = z.object({
  webhookUrl: z
    .url("Paste the full webhook URL")
    .refine((u) => /^https:\/\/(?:canary\.|ptb\.)?(?:discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(u), "That isn't a Discord webhook URL"),
});

type Webhook = { name: string; channel_id: string; guild_id?: string };
type Message = { id: string; channel_id: string };

const MAX_TOTAL_BYTES = 10 * 1024 * 1024;

export const discord: AdapterImpl<typeof schema> = {
  schema,
  async verify({ webhookUrl }, signal) {
    const hook = await readJson<Webhook>(await request(webhookUrl, { signal }), "Discord");
    return { handle: hook.name, name: hook.name };
  },
  async publish({ credentials: { webhookUrl }, text, media, signal }) {
    const hook = await readJson<Webhook>(await request(webhookUrl, { signal }), "Discord");
    const items = media.slice(0, 10);
    const total = items.reduce((sum, m) => sum + m.size, 0);
    if (total > MAX_TOTAL_BYTES) throw new PublishError("Discord webhooks accept up to 10 MB of attachments per message. Use a smaller render or fewer files.");

    const form = new FormData();
    form.append("payload_json", JSON.stringify({ content: text, attachments: items.map((m, i) => ({ id: i, filename: fileNameFor(m) })), allowed_mentions: { parse: [] } }));
    for (const [i, item] of items.entries()) form.append(`files[${i}]`, blobOf(await item.bytes(), item.mime), fileNameFor(item));

    const message = await readJson<Message>(await request(`${webhookUrl}?wait=true`, { method: "POST", body: form, signal, timeoutMs: 120_000 }), "Discord");
    return { externalId: message.id, url: hook.guild_id ? `https://discord.com/channels/${hook.guild_id}/${message.channel_id}/${message.id}` : undefined };
  },
};
