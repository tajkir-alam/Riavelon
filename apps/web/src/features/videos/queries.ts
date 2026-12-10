import "server-only";
import { and, eq, inArray } from "@riavelon/core/db/orm";
import { db, schema } from "@riavelon/core/db";
import type { BrandKit } from "@riavelon/core/domain";
import { getHandbook } from "@riavelon/core/repos/handbook";

export async function getBrandKit(workspaceId: string): Promise<BrandKit> {
  const handbook = await getHandbook(workspaceId);
  return { colors: handbook.colors, fonts: handbook.fonts, logoAssetId: handbook.logoAssetId, businessName: handbook.businessName };
}

export async function assignmentNumbers(workspaceId: string, ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (!wanted.length) return new Map<string, number>();
  const rows = await db
    .select({ id: schema.assignments.id, number: schema.assignments.number })
    .from(schema.assignments)
    .where(and(eq(schema.assignments.workspaceId, workspaceId), inArray(schema.assignments.id, wanted)));
  return new Map(rows.map((r) => [r.id, r.number]));
}
