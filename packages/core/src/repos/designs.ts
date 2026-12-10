import { and, desc, eq, inArray } from "drizzle-orm";
import { db, schema, type DbOrTx } from "../db";
import type { Design } from "../db/schema";
import type { DesignDocument } from "../design/types";
import { newId } from "../id";
import { enqueue, JOBS } from "../queue";

export function listDesigns(workspaceId: string, limit = 200) {
  return db.query.designs.findMany({ where: eq(schema.designs.workspaceId, workspaceId), orderBy: desc(schema.designs.updatedAt), limit });
}

export function getDesign(workspaceId: string, id: string) {
  return db.query.designs.findFirst({ where: and(eq(schema.designs.workspaceId, workspaceId), eq(schema.designs.id, id)) });
}

export function getDesigns(workspaceId: string, ids: string[]) {
  if (!ids.length) return Promise.resolve([] as Design[]);
  return db.query.designs.findMany({ where: and(eq(schema.designs.workspaceId, workspaceId), inArray(schema.designs.id, ids)) });
}

export async function createDesign(
  workspaceId: string,
  input: { name: string; preset: string; document: DesignDocument; createdBy: "owner" | "riavelon"; assignmentId?: string | null },
  tx: DbOrTx = db,
) {
  const [row] = await tx
    .insert(schema.designs)
    .values({ id: newId("dsg"), workspaceId, ...input, assignmentId: input.assignmentId ?? null })
    .returning();
  return row;
}

export async function updateDesign(workspaceId: string, id: string, patch: Partial<Pick<Design, "name" | "preset" | "document" | "renderAssetId" | "renderedAt">>) {
  const [row] = await db.update(schema.designs).set(patch).where(and(eq(schema.designs.workspaceId, workspaceId), eq(schema.designs.id, id))).returning();
  return row;
}

export async function deleteDesign(workspaceId: string, id: string) {
  await db.delete(schema.designs).where(and(eq(schema.designs.workspaceId, workspaceId), eq(schema.designs.id, id)));
}

export function queueDesignRender(workspaceId: string, id: string) {
  return enqueue(JOBS.designRender, { workspaceId, designId: id }, { singletonKey: `design-render:${id}` });
}
