import { and, eq } from "drizzle-orm";
import { decrypt, encrypt } from "./crypto";
import { db, schema } from "./db";
import { DEFAULT_EMPLOYEE, type EmployeeProfile } from "./domain";

export const AI_PROVIDERS = ["anthropic", "gemini"] as const;
export type AiProviderId = (typeof AI_PROVIDERS)[number];

export type ToolSettings = {
  anthropicKey?: string;
  geminiKey?: string;
  /** Which AI does the work when both keys are set. */
  aiProvider?: AiProviderId;
  pexelsKey?: string;
  openaiKey?: string;
  monthlyBudgetUsd: number;
  webResearch: boolean;
  imageGeneration: boolean;
};

/** `daily` / `weekly` switch the reports off when false; `last*` is the workspace-local date of the last one queued. */
export type ReportState = { daily?: boolean; weekly?: boolean; lastDaily?: string; lastWeekly?: string };

export type StarterAssignment = { title: string; type: "posts" | "campaign" | "graphic" | "video" | "content_plan" | "repurpose" | "research"; why: string; instructions: string };
export type OnboardingState = { starters: StarterAssignment[] };

const DEFAULTS = {
  reports: {} as ReportState,
  onboarding: { starters: [] } as OnboardingState,
  employee: DEFAULT_EMPLOYEE as EmployeeProfile,
  tools: { monthlyBudgetUsd: 50, webResearch: true, imageGeneration: true } as ToolSettings,
};

export type SettingKey = keyof typeof DEFAULTS;
export type SettingValue<K extends SettingKey> = (typeof DEFAULTS)[K];

const SECRET_FIELDS: Partial<Record<SettingKey, string[]>> = { tools: ["anthropicKey", "geminiKey", "pexelsKey", "openaiKey"] };
const SEALED = "enc:";

function transformSecrets(key: SettingKey, value: Record<string, unknown>, mode: "seal" | "open") {
  const out = { ...value };
  for (const field of SECRET_FIELDS[key] ?? []) {
    const v = out[field];
    if (typeof v !== "string" || !v) continue;
    if (mode === "seal") out[field] = v.startsWith(SEALED) ? v : SEALED + encrypt(v);
    else out[field] = v.startsWith(SEALED) ? decrypt(v.slice(SEALED.length)) : v;
  }
  return out;
}

export async function getSetting<K extends SettingKey>(workspaceId: string, key: K): Promise<SettingValue<K>> {
  const row = await db.query.workspaceSettings.findFirst({
    where: and(eq(schema.workspaceSettings.workspaceId, workspaceId), eq(schema.workspaceSettings.key, key)),
  });
  const stored = transformSecrets(key, (row?.value as Record<string, unknown>) ?? {}, "open");
  return { ...DEFAULTS[key], ...stored } as SettingValue<K>;
}

/** Merges a patch into a setting. `null` or `undefined` removes a field; secret fields are encrypted at rest. */
export async function setSetting<K extends SettingKey>(workspaceId: string, key: K, patch: { [F in keyof SettingValue<K>]?: SettingValue<K>[F] | null }) {
  const merged: Record<string, unknown> = { ...(await getSetting(workspaceId, key)), ...patch };
  for (const [k, v] of Object.entries(merged)) if (v === undefined || v === null) delete merged[k];
  const value = transformSecrets(key, merged, "seal");
  await db
    .insert(schema.workspaceSettings)
    .values({ workspaceId, key, value })
    .onConflictDoUpdate({ target: [schema.workspaceSettings.workspaceId, schema.workspaceSettings.key], set: { value, updatedAt: new Date() } });
  return merged as SettingValue<K>;
}

export const getEmployee = (workspaceId: string) => getSetting(workspaceId, "employee");
export const getTools = (workspaceId: string) => getSetting(workspaceId, "tools");
