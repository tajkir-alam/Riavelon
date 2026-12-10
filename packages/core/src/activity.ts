import { db, schema, type DbOrTx } from "./db";
import { newId } from "./id";
import type { Activity } from "./db/schema";

export type ActivityInput = Pick<Activity, "workspaceId" | "actor" | "verb" | "subjectType" | "summary"> & {
  subjectId?: string | null;
  userId?: string | null;
};

export async function logActivity(input: ActivityInput, tx: DbOrTx = db) {
  await tx.insert(schema.activity).values({ id: newId("act"), subjectId: null, userId: null, ...input });
}
