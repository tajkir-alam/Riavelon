"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logActivity } from "@riavelon/core/activity";
import { verifyAnthropicKey } from "@riavelon/core/ai";
import { searchStock, StockError } from "@riavelon/core/integrations/pexels";
import { rescheduleAll } from "@riavelon/core/repos/responsibilities";
import { getEmployee, getTools, setSetting } from "@riavelon/core/settings";
import { action, UserFacingError } from "@/server/action";
import { auth } from "@/server/auth";
import { EmployeeSchema } from "./schema";

const MANAGERS = { roles: ["owner" as const, "admin" as const] };

export const saveEmployee = action(
  EmployeeSchema,
  async (employee, { workspace, user }) => {
    const before = await getEmployee(workspace.id);
    await setSetting(workspace.id, "employee", employee);
    if (before.timezone !== employee.timezone || before.workStart !== employee.workStart || before.workEnd !== employee.workEnd) await rescheduleAll(workspace.id);
    if (before.trust !== employee.trust) {
      await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "changed_trust", subjectType: "employee", subjectId: workspace.id, summary: `Set ${employee.name}'s trust level to ${employee.trust}` });
    }
    revalidatePath("/", "layout");
    return null;
  },
  MANAGERS,
);

const KeyField = z.enum(["anthropicKey", "pexelsKey", "openaiKey"]);

export const saveToolKey = action(
  z.object({ field: KeyField, value: z.string().trim().min(8, "That key looks too short").max(400).nullable() }),
  async ({ field, value }, { workspace }) => {
    if (value && field === "anthropicKey") {
      const check = await verifyAnthropicKey(value);
      if (!check.ok) throw new UserFacingError(check.error);
    }
    if (value && field === "pexelsKey") await checkPexels(value);
    if (value && field === "openaiKey") await checkOpenAi(value);
    await setSetting(workspace.id, "tools", { [field]: value });
    revalidatePath("/", "layout");
    return null;
  },
  MANAGERS,
);

export const saveToolPreferences = action(
  z.object({ monthlyBudgetUsd: z.number().min(0).max(100_000), webResearch: z.boolean(), imageGeneration: z.boolean() }),
  async (prefs, { workspace }) => {
    await setSetting(workspace.id, "tools", prefs);
    revalidatePath("/settings/tools");
    return null;
  },
  MANAGERS,
);

export const testToolKey = action(z.object({ field: KeyField }), async ({ field }, { workspace }) => {
  const tools = await getTools(workspace.id);
  const key = tools[field];
  if (!key) throw new UserFacingError("No key saved yet.");
  if (field === "anthropicKey") {
    const check = await verifyAnthropicKey(key);
    if (!check.ok) throw new UserFacingError(check.error);
  } else if (field === "pexelsKey") await checkPexels(key);
  else await checkOpenAi(key);
  return null;
});

async function checkPexels(key: string) {
  try {
    await searchStock(key, "image", "coffee", { perPage: 1 });
  } catch (error) {
    throw new UserFacingError(error instanceof StockError ? error.message : "Could not reach Pexels.");
  }
}

async function checkOpenAi(key: string) {
  const res = await fetch("https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!res) throw new UserFacingError("Could not reach OpenAI.");
  if (res.status === 401 || res.status === 403) throw new UserFacingError("OpenAI rejected the key.");
  if (!res.ok) throw new UserFacingError(`OpenAI returned an error (${res.status}).`);
}

function authError(error: unknown, fallback: string): never {
  const message = error && typeof error === "object" && "body" in error ? (error as { body?: { message?: string } }).body?.message : undefined;
  throw new UserFacingError(message || (error instanceof Error && error.message) || fallback);
}

const Role = z.enum(["admin", "member"]);

export const inviteMember = action(
  z.object({ email: z.email("Enter a valid email").trim().toLowerCase(), role: Role }),
  async ({ email, role }, { workspace }) => {
    try {
      await auth.api.createInvitation({ body: { email, role, organizationId: workspace.id, resend: true }, headers: await headers() });
    } catch (error) {
      authError(error, "Could not send the invitation.");
    }
    revalidatePath("/settings/team");
    return null;
  },
  MANAGERS,
);

export const cancelInvite = action(
  z.object({ invitationId: z.string() }),
  async ({ invitationId }) => {
    try {
      await auth.api.cancelInvitation({ body: { invitationId }, headers: await headers() });
    } catch (error) {
      authError(error, "Could not cancel the invitation.");
    }
    revalidatePath("/settings/team");
    return null;
  },
  MANAGERS,
);

export const changeMemberRole = action(
  z.object({ memberId: z.string(), role: Role }),
  async ({ memberId, role }, { workspace }) => {
    try {
      await auth.api.updateMemberRole({ body: { memberId, role, organizationId: workspace.id }, headers: await headers() });
    } catch (error) {
      authError(error, "Could not change the role.");
    }
    revalidatePath("/settings/team");
    return null;
  },
  MANAGERS,
);

export const removeMember = action(
  z.object({ memberId: z.string() }),
  async ({ memberId }, { workspace }) => {
    try {
      await auth.api.removeMember({ body: { memberIdOrEmail: memberId, organizationId: workspace.id }, headers: await headers() });
    } catch (error) {
      authError(error, "Could not remove the member.");
    }
    revalidatePath("/settings/team");
    return null;
  },
  MANAGERS,
);

export const deleteWorkspace = action(
  z.object({ confirm: z.string() }),
  async ({ confirm }, { workspace }) => {
    if (confirm.trim() !== workspace.name) throw new UserFacingError("Type the workspace name exactly to confirm.");
    try {
      await auth.api.deleteOrganization({ body: { organizationId: workspace.id }, headers: await headers() });
    } catch (error) {
      authError(error, "Could not delete the workspace.");
    }
    revalidatePath("/", "layout");
    return null;
  },
  { roles: ["owner"] },
);
