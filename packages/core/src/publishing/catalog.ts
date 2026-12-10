import { PLATFORMS, type PlatformId } from "../domain";

export const ADAPTER_IDS = ["bluesky", "mastodon", "telegram", "discord", "linkedin", "facebook", "instagram", "threads", "x", "webhook", "manual"] as const;
export type AdapterId = (typeof ADAPTER_IDS)[number];

export type CredentialField = {
  key: string;
  label: string;
  type: "text" | "secret" | "url";
  placeholder?: string;
  help?: string;
  optional?: boolean;
};

export type AdapterInfo = {
  id: AdapterId;
  label: string;
  /** The platform this adapter posts to; null when the owner picks a target (webhook, manual). */
  platform: PlatformId | null;
  description: string;
  fields: CredentialField[];
  guide: string[];
  docsUrl?: string;
  media: { maxItems: number; video: boolean; required?: boolean; jpegOnly?: boolean };
};

export const ADAPTERS_INFO: Record<AdapterId, AdapterInfo> = {
  bluesky: {
    id: "bluesky",
    label: "Bluesky",
    platform: "bluesky",
    description: "Posts with images and rich-text links and hashtags.",
    fields: [
      { key: "identifier", label: "Handle or email", type: "text", placeholder: "yourbrand.bsky.social" },
      { key: "appPassword", label: "App password", type: "secret", placeholder: "xxxx-xxxx-xxxx-xxxx", help: "Create one in Settings → Privacy and security → App passwords." },
      { key: "service", label: "PDS URL", type: "url", placeholder: "https://bsky.social", optional: true, help: "Only needed for self-hosted accounts." },
    ],
    guide: ["Open Bluesky → Settings → Privacy and security → App passwords.", "Create a password named “Riavelon” and paste it here.", "Never use your main account password."],
    docsUrl: "https://bsky.app/settings/app-passwords",
    media: { maxItems: 4, video: false },
  },
  mastodon: {
    id: "mastodon",
    label: "Mastodon",
    platform: "mastodon",
    description: "Statuses with up to four images or a video on any instance.",
    fields: [
      { key: "instanceUrl", label: "Instance URL", type: "url", placeholder: "https://mastodon.social" },
      { key: "accessToken", label: "Access token", type: "secret", help: "Preferences → Development → New application with write:statuses and write:media." },
    ],
    guide: ["On your instance open Preferences → Development → New application.", "Grant the scopes read:accounts, write:statuses and write:media.", "Copy “Your access token”."],
    media: { maxItems: 4, video: true },
  },
  telegram: {
    id: "telegram",
    label: "Telegram",
    platform: "telegram",
    description: "Posts to a channel or group through your own bot.",
    fields: [
      { key: "botToken", label: "Bot token", type: "secret", placeholder: "123456:ABC-DEF…", help: "From @BotFather → /newbot." },
      { key: "chatId", label: "Channel or chat", type: "text", placeholder: "@yourchannel or -100123456789" },
    ],
    guide: ["Message @BotFather, run /newbot and copy the token.", "Add the bot to your channel as an administrator with “Post messages”.", "Use the public @username of the channel, or the numeric chat id for private ones."],
    media: { maxItems: 10, video: true },
  },
  discord: {
    id: "discord",
    label: "Discord",
    platform: "discord",
    description: "Announces in a server channel through a webhook.",
    fields: [{ key: "webhookUrl", label: "Webhook URL", type: "url", placeholder: "https://discord.com/api/webhooks/…" }],
    guide: ["Open the channel settings → Integrations → Webhooks.", "Create a webhook, name it after your brand and copy its URL."],
    media: { maxItems: 10, video: true },
  },
  linkedin: {
    id: "linkedin",
    label: "LinkedIn",
    platform: "linkedin",
    description: "Posts to a member profile or a company page.",
    fields: [
      { key: "accessToken", label: "Access token", type: "secret", help: "OAuth token with w_member_social (profile) or w_organization_social (page)." },
      { key: "authorUrn", label: "Author URN", type: "text", placeholder: "urn:li:person:abc123 or urn:li:organization:123" },
      { key: "apiVersion", label: "API version", type: "text", placeholder: "202609", optional: true, help: "LinkedIn-Version header (YYYYMM). Leave empty for the default." },
    ],
    guide: ["Create an app at linkedin.com/developers and add the “Share on LinkedIn” or Community Management product.", "Generate a token with the posting scope in the token generator.", "Use urn:li:person:<id> for yourself or urn:li:organization:<id> for a page you administer."],
    docsUrl: "https://www.linkedin.com/developers/tools/oauth/token-generator",
    media: { maxItems: 9, video: true },
  },
  facebook: {
    id: "facebook",
    label: "Facebook Page",
    platform: "facebook",
    description: "Posts text, photos and videos to a Page you manage.",
    fields: [
      { key: "pageId", label: "Page ID", type: "text", placeholder: "1234567890" },
      { key: "pageToken", label: "Page access token", type: "secret", help: "A long-lived Page token with pages_manage_posts." },
    ],
    guide: ["In Meta for Developers create an app and open the Graph API Explorer.", "Request pages_manage_posts and pages_read_engagement, then pick your Page to get a Page token.", "Exchange it for a long-lived token so posting keeps working."],
    docsUrl: "https://developers.facebook.com/tools/explorer/",
    media: { maxItems: 10, video: true },
  },
  instagram: {
    id: "instagram",
    label: "Instagram",
    platform: "instagram",
    description: "Publishes photos, carousels and Reels to a professional account.",
    fields: [
      { key: "accountId", label: "Instagram account ID", type: "text", placeholder: "17841400000000000" },
      { key: "accessToken", label: "Access token", type: "secret", help: "Token with instagram_basic and instagram_content_publish." },
    ],
    guide: ["Your Instagram must be a Business or Creator account linked to a Facebook Page.", "In the Graph API Explorer request instagram_basic and instagram_content_publish.", "Query me/accounts?fields=instagram_business_account to find the account ID."],
    media: { maxItems: 10, video: true, required: true, jpegOnly: true },
  },
  threads: {
    id: "threads",
    label: "Threads",
    platform: "threads",
    description: "Publishes text, images, videos and carousels.",
    fields: [
      { key: "userId", label: "Threads user ID", type: "text" },
      { key: "accessToken", label: "Access token", type: "secret", help: "Token with threads_basic and threads_content_publish." },
    ],
    guide: ["Create a Meta app with the Threads use case.", "Generate a user token with threads_basic and threads_content_publish.", "Call /me?fields=id on graph.threads.net to read your user ID."],
    media: { maxItems: 10, video: true },
  },
  x: {
    id: "x",
    label: "X",
    platform: "x",
    description: "Posts with up to four images or one video.",
    fields: [
      { key: "apiKey", label: "API key", type: "secret" },
      { key: "apiSecret", label: "API key secret", type: "secret" },
      { key: "accessToken", label: "Access token", type: "secret" },
      { key: "accessSecret", label: "Access token secret", type: "secret" },
    ],
    guide: ["In the X developer portal set your app's permissions to Read and write.", "Regenerate the access token and secret after changing permissions.", "Paste the four keys from “Keys and tokens”."],
    docsUrl: "https://developer.x.com/en/portal/dashboard",
    media: { maxItems: 4, video: true },
  },
  webhook: {
    id: "webhook",
    label: "Webhook",
    platform: null,
    description: "Sends each post to your own endpoint, Zapier, Make or n8n.",
    fields: [
      { key: "url", label: "Endpoint URL", type: "url", placeholder: "https://hooks.example.com/riavelon" },
      { key: "secret", label: "Signing secret", type: "secret", help: "Used to sign every request with HMAC-SHA256 (X-Riavelon-Signature)." },
    ],
    guide: ["Riavelon POSTs JSON with the post text and time-limited media URLs.", "Verify X-Riavelon-Signature: t=<unix>,v1=hex(HMAC-SHA256(secret, `${t}.${body}`)).", "Respond 2xx, optionally with {\"url\": \"…\"} to link the live post."],
    media: { maxItems: 20, video: true },
  },
  manual: {
    id: "manual",
    label: "Manual hand-off",
    platform: null,
    description: "Riavelon prepares everything and drops it in your Inbox to post yourself.",
    fields: [],
    guide: ["Use this for platforms without an open API, such as TikTok.", "At the scheduled time the final text and media land in your Inbox, ready to copy."],
    media: { maxItems: 20, video: true },
  },
};

/** Channels store their adapter (and, for generic adapters, the target) in one column: "bluesky", "webhook:tiktok". */
export function encodeChannelPlatform(adapter: AdapterId, target: PlatformId) {
  const info = ADAPTERS_INFO[adapter];
  return info.platform ? adapter : `${adapter}:${target}`;
}

export function parseChannelPlatform(value: string): { adapter: AdapterId; platform: PlatformId } | null {
  const [adapter, target] = value.split(":") as [AdapterId, PlatformId | undefined];
  const info = ADAPTERS_INFO[adapter];
  if (!info) return null;
  const platform = info.platform ?? target;
  return platform && platform in PLATFORMS ? { adapter, platform } : null;
}

export function adaptersFor(platform: PlatformId): AdapterInfo[] {
  return Object.values(ADAPTERS_INFO).filter((a) => a.platform === platform || a.platform === null);
}
