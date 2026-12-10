import { and, desc, eq } from "drizzle-orm";
import { decryptJson, encryptJson } from "../crypto";
import { db, schema } from "../db";
import type { Channel } from "../db/schema";
import { newId } from "../id";

export type ChannelSummary = Omit<Channel, "credentials">;
export type ChannelWithCredentials = ChannelSummary & { credentials: Record<string, string> };

const strip = ({ credentials: _credentials, ...rest }: Channel): ChannelSummary => rest;
const reveal = (row: Channel): ChannelWithCredentials => ({ ...strip(row), credentials: decryptJson<Record<string, string>>(row.credentials) });
const scoped = (workspaceId: string, id: string) => and(eq(schema.channels.workspaceId, workspaceId), eq(schema.channels.id, id));

export async function listChannels(workspaceId: string): Promise<ChannelSummary[]> {
  const rows = await db.query.channels.findMany({ where: eq(schema.channels.workspaceId, workspaceId), orderBy: desc(schema.channels.createdAt) });
  return rows.map(strip);
}

export async function listChannelsWithCredentials(workspaceId: string): Promise<ChannelWithCredentials[]> {
  const rows = await db.query.channels.findMany({ where: eq(schema.channels.workspaceId, workspaceId) });
  return rows.map(reveal);
}

export async function getChannelWithCredentials(workspaceId: string, id: string): Promise<ChannelWithCredentials | null> {
  const row = await db.query.channels.findFirst({ where: scoped(workspaceId, id) });
  return row ? reveal(row) : null;
}

export async function createChannel(workspaceId: string, input: { platform: string; name: string; handle: string; credentials: Record<string, string> }) {
  const [row] = await db
    .insert(schema.channels)
    .values({ id: newId("chn"), workspaceId, platform: input.platform, name: input.name, handle: input.handle, credentials: encryptJson(input.credentials) })
    .returning();
  return strip(row);
}

export async function replaceChannelCredentials(workspaceId: string, id: string, input: { name: string; handle: string; credentials: Record<string, string> }) {
  const [row] = await db
    .update(schema.channels)
    .set({ name: input.name, handle: input.handle, credentials: encryptJson(input.credentials), status: "connected", lastError: null })
    .where(scoped(workspaceId, id))
    .returning();
  return row ? strip(row) : null;
}

export async function markChannel(workspaceId: string, id: string, result: { ok: boolean; error?: string }) {
  await db
    .update(schema.channels)
    .set(result.ok ? { status: "connected", lastError: null, lastUsedAt: new Date() } : { status: "error", lastError: result.error ?? "Unknown error" })
    .where(scoped(workspaceId, id));
}

export async function deleteChannel(workspaceId: string, id: string) {
  await db.delete(schema.channels).where(scoped(workspaceId, id));
}
