import { and, eq, gte, sum } from "drizzle-orm";
import { db, schema } from "../db";
import { newId } from "../id";

export type UsageInput = {
  provider: "anthropic" | "gemini" | "pexels" | "openai";
  model: string;
  purpose: string;
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  units?: number;
  costUsd: number;
};

export async function recordUsage(workspaceId: string, input: UsageInput) {
  await db.insert(schema.aiUsage).values({ id: newId("use"), workspaceId, ...input });
}

export function startOfMonth(date = new Date()) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

export async function spendSince(workspaceId: string, since: Date) {
  const [row] = await db
    .select({ total: sum(schema.aiUsage.costUsd) })
    .from(schema.aiUsage)
    .where(and(eq(schema.aiUsage.workspaceId, workspaceId), gte(schema.aiUsage.createdAt, since)));
  return Number(row?.total ?? 0);
}

export const monthSpend = (workspaceId: string) => spendSince(workspaceId, startOfMonth());
