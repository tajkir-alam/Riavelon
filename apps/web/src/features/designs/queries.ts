import "server-only";
import { brandKitFrom } from "@riavelon/core/design";
import { db, schema } from "@riavelon/core/db";
import { and, eq, inArray } from "@riavelon/core/db/orm";
import { getHandbook } from "@riavelon/core/repos/handbook";
import type { AssignmentRef } from "./dto";

export async function getBrandKit(workspaceId: string) {
  return brandKitFrom(await getHandbook(workspaceId));
}

export async function getAssignmentRefs(workspaceId: string, ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (!wanted.length) return new Map<string, AssignmentRef>();
  const rows = await db
    .select({ id: schema.assignments.id, number: schema.assignments.number, title: schema.assignments.title })
    .from(schema.assignments)
    .where(and(eq(schema.assignments.workspaceId, workspaceId), inArray(schema.assignments.id, wanted)));
  return new Map(rows.map((row) => [row.id, row]));
}
