import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "../db";
import type { Handbook } from "../db/schema";
import { DEFAULT_COLORS, DEFAULT_FONTS, DEFAULT_VOICE } from "../domain";
import { newId } from "../id";

export async function getHandbook(workspaceId: string): Promise<Handbook> {
  const existing = await db.query.handbook.findFirst({ where: eq(schema.handbook.workspaceId, workspaceId) });
  if (existing) return existing;
  const org = await db.query.organization.findFirst({ where: eq(schema.organization.id, workspaceId) });
  const [created] = await db
    .insert(schema.handbook)
    .values({ workspaceId, businessName: org?.name ?? "", voice: DEFAULT_VOICE, colors: DEFAULT_COLORS, fonts: DEFAULT_FONTS })
    .onConflictDoNothing()
    .returning();
  return created ?? (await db.query.handbook.findFirst({ where: eq(schema.handbook.workspaceId, workspaceId) }))!;
}

export type HandbookPatch = Partial<Omit<Handbook, "workspaceId" | "updatedAt">>;

export async function updateHandbook(workspaceId: string, patch: HandbookPatch) {
  await getHandbook(workspaceId);
  const [row] = await db.update(schema.handbook).set(patch).where(eq(schema.handbook.workspaceId, workspaceId)).returning();
  return row;
}

export function listPreferences(workspaceId: string) {
  return db.query.preferences.findMany({ where: eq(schema.preferences.workspaceId, workspaceId), orderBy: desc(schema.preferences.createdAt) });
}

export async function addPreference(workspaceId: string, content: string, source: "owner" | "riavelon", assignmentId?: string) {
  const [row] = await db
    .insert(schema.preferences)
    .values({ id: newId("pref"), workspaceId, content: content.trim(), source, assignmentId: assignmentId ?? null })
    .returning();
  return row;
}

export async function updatePreference(workspaceId: string, id: string, content: string) {
  await db.update(schema.preferences).set({ content: content.trim() }).where(and(eq(schema.preferences.workspaceId, workspaceId), eq(schema.preferences.id, id)));
}

export async function deletePreference(workspaceId: string, id: string) {
  await db.delete(schema.preferences).where(and(eq(schema.preferences.workspaceId, workspaceId), eq(schema.preferences.id, id)));
}
