import type { Metadata } from "next";
import { listChannels } from "@riavelon/core/repos/channels";
import { ChannelsManager } from "@/components/channels/channels-manager";
import { toChannelDTO, type ChannelDTO } from "@/features/channels/dto";
import { canManage, requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Channels" };

export default async function ChannelsSettingsPage() {
  const { workspace, role } = await requireWorkspace();
  const channels = (await listChannels(workspace.id)).map(toChannelDTO).filter((c): c is ChannelDTO => !!c);
  return <ChannelsManager initial={channels} canManage={canManage(role)} />;
}
