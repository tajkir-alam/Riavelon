import type { PlatformId } from "@riavelon/core/domain";
import { parseChannelPlatform, type AdapterId } from "@riavelon/core/publishing";
import type { ChannelSummary } from "@riavelon/core/repos/channels";

export type ChannelDTO = {
  id: string;
  adapter: AdapterId;
  platform: PlatformId;
  name: string;
  handle: string;
  status: "connected" | "error";
  lastError: string | null;
  lastUsedAt: string | null;
  createdAt: string;
};

export function toChannelDTO(channel: ChannelSummary): ChannelDTO | null {
  const parsed = parseChannelPlatform(channel.platform);
  if (!parsed) return null;
  return {
    id: channel.id,
    adapter: parsed.adapter,
    platform: parsed.platform,
    name: channel.name,
    handle: channel.handle,
    status: channel.status,
    lastError: channel.lastError,
    lastUsedAt: channel.lastUsedAt?.toISOString() ?? null,
    createdAt: channel.createdAt.toISOString(),
  };
}
