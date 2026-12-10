import { z } from "zod";
import { blobOf, fileNameFor, PublishError, readJson, request } from "../http";
import type { AdapterImpl, PublishMedia } from "../types";

const schema = z.object({
  botToken: z.string().trim().regex(/^\d+:[\w-]{30,}$/, "That doesn't look like a bot token from @BotFather"),
  chatId: z.string().trim().regex(/^(@[A-Za-z0-9_]{4,}|-?\d+)$/, "Use @channelname or a numeric chat id"),
});
type Creds = z.infer<typeof schema>;

type TgResponse<T> = { ok: boolean; result: T; description?: string };
type Chat = { id: number; title?: string; username?: string; type: string };
type Message = { message_id: number; chat: Chat };

const CAPTION_LIMIT = 1024;
const MAX_FILE_BYTES = 50 * 1024 * 1024;

async function call<T>({ botToken }: Creds, method: string, body: FormData | Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const isForm = body instanceof FormData;
  const res = await request(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: "POST",
    headers: isForm ? undefined : { "Content-Type": "application/json" },
    body: isForm ? body : JSON.stringify(body),
    signal,
    timeoutMs: 180_000,
  });
  const data = await readJson<TgResponse<T>>(res, "Telegram");
  if (!data.ok) throw new PublishError(`Telegram: ${data.description ?? "request failed"}`);
  return data.result;
}

const kindOf = (m: PublishMedia) => (m.kind === "video" ? "video" : "photo");

function messageUrl(chat: Chat, messageId: number) {
  if (chat.username) return `https://t.me/${chat.username}/${messageId}`;
  const id = String(chat.id);
  return id.startsWith("-100") ? `https://t.me/c/${id.slice(4)}/${messageId}` : undefined;
}

export const telegram: AdapterImpl<typeof schema> = {
  schema,
  async verify(c, signal) {
    const me = await call<{ username: string }>(c, "getMe", {}, signal);
    const chat = await call<Chat>(c, "getChat", { chat_id: c.chatId }, signal).catch(() => {
      throw new PublishError(`@${me.username} can't see ${c.chatId}. Add the bot to the channel as an administrator.`);
    });
    return { handle: chat.username ? `@${chat.username}` : chat.title ?? String(chat.id), name: chat.title ?? chat.username ?? `@${me.username}` };
  },
  async publish({ credentials, text, media, signal }) {
    for (const m of media) if (m.size > MAX_FILE_BYTES) throw new PublishError(`“${m.name}” is over Telegram's 50 MB bot upload limit.`);
    const items = media.slice(0, 10);
    const longCaption = text.length > CAPTION_LIMIT;

    let first: Message;
    if (items.length === 0) {
      first = await call<Message>(credentials, "sendMessage", { chat_id: credentials.chatId, text, link_preview_options: { is_disabled: false } }, signal);
    } else if (items.length === 1) {
      const item = items[0];
      const kind = kindOf(item);
      const form = new FormData();
      form.append("chat_id", credentials.chatId);
      form.append(kind, blobOf(await item.bytes(), item.mime), fileNameFor(item));
      if (!longCaption) form.append("caption", text);
      if (kind === "video") form.append("supports_streaming", "true");
      first = await call<Message>(credentials, kind === "video" ? "sendVideo" : "sendPhoto", form, signal);
    } else {
      const form = new FormData();
      form.append("chat_id", credentials.chatId);
      const group = [];
      for (const [i, item] of items.entries()) {
        form.append(`file${i}`, blobOf(await item.bytes(), item.mime), fileNameFor(item));
        group.push({ type: kindOf(item), media: `attach://file${i}`, ...(i === 0 && !longCaption ? { caption: text } : {}) });
      }
      form.append("media", JSON.stringify(group));
      [first] = await call<Message[]>(credentials, "sendMediaGroup", form, signal);
    }
    if (items.length > 0 && longCaption) await call<Message>(credentials, "sendMessage", { chat_id: credentials.chatId, text }, signal);
    return { externalId: String(first.message_id), url: messageUrl(first.chat, first.message_id) };
  },
};
