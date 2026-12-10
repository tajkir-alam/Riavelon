import type { z } from "zod";
import { bluesky } from "./adapters/bluesky";
import { discord } from "./adapters/discord";
import { linkedin } from "./adapters/linkedin";
import { manual } from "./adapters/manual";
import { mastodon } from "./adapters/mastodon";
import { facebook, instagram, threads } from "./adapters/meta";
import { telegram } from "./adapters/telegram";
import { webhook } from "./adapters/webhook";
import { x } from "./adapters/x";
import { ADAPTERS_INFO, type AdapterId } from "./catalog";
import { PublishError } from "./http";
import type { AdapterImpl, ChannelAdapter } from "./types";

type AnyImpl = AdapterImpl<z.ZodType<Record<string, string>>>;

const IMPLEMENTATIONS: Record<AdapterId, AnyImpl> = { bluesky, mastodon, telegram, discord, linkedin, facebook, instagram, threads, x, webhook, manual } as Record<AdapterId, AnyImpl>;

export class CredentialsError extends PublishError {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}

export function parseCredentials(id: AdapterId, raw: Record<string, string>): Record<string, string> {
  const result = IMPLEMENTATIONS[id].schema.safeParse(raw);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new CredentialsError(issue?.message ?? "Some credentials are invalid.", issue?.path[0]?.toString());
  }
  return result.data;
}

function build(id: AdapterId): ChannelAdapter {
  const impl = IMPLEMENTATIONS[id];
  return {
    ...ADAPTERS_INFO[id],
    verify: (credentials, signal) => impl.verify(parseCredentials(id, credentials), signal),
    publish: (ctx) => impl.publish({ ...ctx, credentials: parseCredentials(id, ctx.credentials) }),
  };
}

export const ADAPTERS = Object.fromEntries((Object.keys(IMPLEMENTATIONS) as AdapterId[]).map((id) => [id, build(id)])) as Record<AdapterId, ChannelAdapter>;

export const getAdapter = (id: AdapterId): ChannelAdapter => ADAPTERS[id];
