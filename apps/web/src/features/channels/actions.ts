"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logActivity } from "@riavelon/core/activity";
import { PLATFORM_IDS, PLATFORMS } from "@riavelon/core/domain";
import { ADAPTER_IDS, ADAPTERS_INFO } from "@riavelon/core/publishing";
import { deleteChannel, listChannels } from "@riavelon/core/repos/channels";
import { connectChannel, PublishError, testChannel } from "@riavelon/core/services/publishing";
import { action, UserFacingError } from "@/server/action";
import { toChannelDTO, type ChannelDTO } from "./dto";

const MANAGERS = { roles: ["owner", "admin"] as ("owner" | "admin")[] };

async function friendly<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof PublishError) throw new UserFacingError(error.message);
    throw error;
  }
}

function refresh() {
  revalidatePath("/settings/channels");
  revalidatePath("/posts", "layout");
}

export const connectChannelAction = action(
  z.object({
    adapter: z.enum(ADAPTER_IDS),
    target: z.enum(PLATFORM_IDS).optional(),
    credentials: z.record(z.string(), z.string().max(4000)),
    replaceId: z.string().optional(),
  }),
  async (input, { workspace, user }): Promise<ChannelDTO> => {
    const channel = await friendly(() => connectChannel(workspace.id, input, AbortSignal.timeout(45_000)));
    const dto = toChannelDTO(channel);
    if (!dto) throw new UserFacingError("The channel was saved but couldn't be read back.");
    const where = ADAPTERS_INFO[input.adapter].platform ? ADAPTERS_INFO[input.adapter].label : `${PLATFORMS[dto.platform].label} (${ADAPTERS_INFO[input.adapter].label})`;
    await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: input.replaceId ? "reconnected" : "connected", subjectType: "channel", subjectId: dto.id, summary: `${input.replaceId ? "Reconnected" : "Connected"} ${where} as ${dto.handle}` });
    refresh();
    return dto;
  },
  MANAGERS,
);

export const testChannelAction = action(z.object({ id: z.string() }), async ({ id }, { workspace }) => {
  try {
    const outcome = await testChannel(workspace.id, id, AbortSignal.timeout(30_000));
    return { ok: true as const, handle: outcome.handle };
  } catch (error) {
    return { ok: false as const, error: error instanceof PublishError ? error.message : "The connection test failed." };
  } finally {
    refresh();
  }
}, MANAGERS);

export const disconnectChannel = action(z.object({ id: z.string() }), async ({ id }, { workspace, user }) => {
  const channel = (await listChannels(workspace.id)).find((c) => c.id === id);
  if (!channel) return null;
  await deleteChannel(workspace.id, id);
  await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "disconnected", subjectType: "channel", subjectId: id, summary: `Disconnected ${channel.name}` });
  refresh();
  return null;
}, MANAGERS);
