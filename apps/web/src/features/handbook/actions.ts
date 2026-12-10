"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logActivity } from "@riavelon/core/activity";
import { reviewHandbook } from "@riavelon/core/ai";
import { createAssignment } from "@riavelon/core/repos/assignments";
import { addPreference, deletePreference, getHandbook, updateHandbook, updatePreference } from "@riavelon/core/repos/handbook";
import { rescheduleAll } from "@riavelon/core/repos/responsibilities";
import { getEmployee, getSetting, setSetting } from "@riavelon/core/settings";
import { defaultBriefFields } from "@riavelon/core/work-types";
import { action, UserFacingError } from "@/server/action";
import { EmployeeSchema } from "@/features/settings/schema";
import { HandbookPatchSchema } from "./schema";

const MANAGERS = { roles: ["owner" as const, "admin" as const] };

export const saveHandbook = action(
  HandbookPatchSchema,
  async (patch, { workspace, user }) => {
    if (!Object.keys(patch).length) return null;
    await updateHandbook(workspace.id, patch);
    await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "updated", subjectType: "handbook", subjectId: workspace.id, summary: "Updated the handbook" });
    revalidatePath("/handbook");
    return null;
  },
  MANAGERS,
);

export const saveOnboardingEmployee = action(
  EmployeeSchema,
  async (employee, { workspace }) => {
    await setSetting(workspace.id, "employee", employee);
    return null;
  },
  MANAGERS,
);

export const completeOnboarding = action(
  z.object({}),
  async (_, { workspace, user }) => {
    const handbook = await getHandbook(workspace.id);
    if (!handbook.businessName.trim()) throw new UserFacingError("Add the business name first.");
    if (!handbook.onboardedAt) {
      await updateHandbook(workspace.id, { onboardedAt: new Date() });
      await rescheduleAll(workspace.id);
      const employee = await getEmployee(workspace.id);
      await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "hired", subjectType: "employee", subjectId: workspace.id, summary: `Onboarded ${employee.name}` });
    }
    return null;
  },
  MANAGERS,
);

export type RiavelonNotes = { summary: string; starters: { title: string; type: string; why: string; instructions: string }[]; reviewed: boolean };

async function readNotes(workspaceId: string, reviewed: boolean): Promise<RiavelonNotes> {
  const [handbook, onboarding] = await Promise.all([getHandbook(workspaceId), getSetting(workspaceId, "onboarding")]);
  return { summary: handbook.summary, starters: onboarding.starters, reviewed };
}

/** Riavelon reads the handbook (10–30 s) and writes notes plus starter assignments. */
export const askRiavelonToReview = action(
  z.object({}),
  async (_, { workspace }) => {
    const reviewed = await reviewHandbook(workspace.id);
    revalidatePath("/handbook");
    return readNotes(workspace.id, reviewed);
  },
  MANAGERS,
);

export const assignStarter = action(
  z.object({ title: z.string().min(1).max(200) }),
  async ({ title }, { workspace, user }) => {
    const [onboarding, handbook] = await Promise.all([getSetting(workspace.id, "onboarding"), getHandbook(workspace.id)]);
    const starter = onboarding.starters.find((s) => s.title === title);
    if (!starter) throw new UserFacingError("That suggestion is no longer available.");
    const assignment = await createAssignment(workspace.id, {
      title: starter.title,
      type: starter.type,
      brief: { instructions: starter.instructions, fields: defaultBriefFields(starter.type), referenceAssetIds: [], platforms: handbook.platforms },
      createdByUserId: user.id,
    });
    await setSetting(workspace.id, "onboarding", { starters: onboarding.starters.filter((s) => s.title !== title) });
    revalidatePath("/", "layout");
    return { id: assignment.id, number: assignment.number };
  },
  MANAGERS,
);

export const dismissStarter = action(
  z.object({ title: z.string().min(1).max(200) }),
  async ({ title }, { workspace }) => {
    const onboarding = await getSetting(workspace.id, "onboarding");
    await setSetting(workspace.id, "onboarding", { starters: onboarding.starters.filter((s) => s.title !== title) });
    return null;
  },
  MANAGERS,
);

const PreferenceText = z.string().trim().min(3, "Write a short instruction").max(300);

export const addOwnerPreference = action(
  z.object({ content: PreferenceText }),
  async ({ content }, { workspace }) => {
    const row = await addPreference(workspace.id, content, "owner");
    revalidatePath("/handbook");
    return { id: row.id, content: row.content, source: row.source, assignmentId: row.assignmentId, createdAt: row.createdAt.toISOString() };
  },
  MANAGERS,
);

export const editPreference = action(
  z.object({ id: z.string(), content: PreferenceText }),
  async ({ id, content }, { workspace }) => {
    await updatePreference(workspace.id, id, content);
    revalidatePath("/handbook");
    return null;
  },
  MANAGERS,
);

export const removePreference = action(
  z.object({ id: z.string() }),
  async ({ id }, { workspace }) => {
    await deletePreference(workspace.id, id);
    revalidatePath("/handbook");
    return null;
  },
  MANAGERS,
);
