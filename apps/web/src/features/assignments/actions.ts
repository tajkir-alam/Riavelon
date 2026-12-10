"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ASSIGNMENT_TYPES } from "@riavelon/core/db/schema";
import { PLATFORM_IDS } from "@riavelon/core/domain";
import {
  addComment,
  answerQuestion,
  approveAssignment,
  createAssignment,
  getAssignment,
  requestChanges,
  retryAssignment,
  setAssignmentStatus,
} from "@riavelon/core/repos/assignments";
import { addPreference } from "@riavelon/core/repos/handbook";
import { getWorkType } from "@riavelon/core/work-types";
import { action, UserFacingError } from "@/server/action";

const BriefValue = z.union([z.string().max(10_000), z.number(), z.boolean(), z.array(z.string().max(200)).max(20)]);

const NewAssignment = z.object({
  type: z.enum(ASSIGNMENT_TYPES),
  title: z.string().trim().min(3, "Give the assignment a short title").max(140),
  instructions: z.string().trim().max(10_000),
  fields: z.record(z.string(), BriefValue),
  platforms: z.array(z.enum(PLATFORM_IDS)).max(10),
  referenceAssetIds: z.array(z.string()).max(20),
  priority: z.enum(["low", "normal", "high", "urgent"]),
  dueAt: z.iso.datetime({ offset: true }).nullable(),
});

function refresh(id?: string) {
  revalidatePath("/", "layout");
  if (id) revalidatePath(`/assignments/${id}`);
}

async function load(workspaceId: string, id: string) {
  const assignment = await getAssignment(workspaceId, id);
  if (!assignment) throw new UserFacingError("This assignment no longer exists.");
  return assignment;
}

export const assignWork = action(NewAssignment, async (input, { workspace, user }) => {
  const work = getWorkType(input.type);
  for (const field of work.fields) {
    const value = input.fields[field.key];
    if (field.required && (value === undefined || value === "" || (Array.isArray(value) && !value.length))) throw new UserFacingError(`“${field.label}” is required.`);
  }
  if (work.usesPlatforms && !input.platforms.length) throw new UserFacingError("Pick at least one platform.");
  if (input.dueAt && new Date(input.dueAt).getTime() < Date.now()) throw new UserFacingError("The deadline is in the past.");

  const assignment = await createAssignment(workspace.id, {
    title: input.title,
    type: input.type,
    brief: { instructions: input.instructions, fields: input.fields, referenceAssetIds: input.referenceAssetIds, platforms: work.usesPlatforms ? input.platforms : [] },
    priority: input.priority,
    dueAt: input.dueAt ? new Date(input.dueAt) : null,
    createdByUserId: user.id,
  });
  refresh();
  return { id: assignment.id, number: assignment.number };
});

export const answer = action(z.object({ id: z.string(), answer: z.string().trim().min(1, "Write an answer").max(5000) }), async ({ id, answer }, { workspace, user }) => {
  const assignment = await load(workspace.id, id);
  if (assignment.status !== "waiting") throw new UserFacingError("Riavelon isn't waiting for an answer on this assignment.");
  await answerQuestion(workspace.id, id, user.id, answer);
  refresh(id);
  return null;
});

export const comment = action(z.object({ id: z.string(), body: z.string().trim().min(1).max(5000) }), async ({ id, body }, { workspace, user }) => {
  await load(workspace.id, id);
  await addComment(workspace.id, id, user.id, body);
  refresh(id);
  return null;
});

export const approve = action(z.object({ id: z.string(), note: z.string().trim().max(2000).optional() }), async ({ id, note }, { workspace, user }) => {
  const assignment = await load(workspace.id, id);
  if (assignment.status !== "review") throw new UserFacingError("Only handed-in work can be approved.");
  await approveAssignment(workspace.id, id, user.id, note ?? "");
  refresh(id);
  return null;
});

export const askForChanges = action(
  z.object({ id: z.string(), note: z.string().trim().min(5, "Tell Riavelon what to change").max(5000), remember: z.string().trim().max(300).optional() }),
  async ({ id, note, remember }, { workspace, user }) => {
    const assignment = await load(workspace.id, id);
    if (assignment.status !== "review" && assignment.status !== "done") throw new UserFacingError("Changes can be requested once the work is handed in.");
    if (remember) await addPreference(workspace.id, remember, "owner", id);
    await requestChanges(workspace.id, id, user.id, note);
    refresh(id);
    return null;
  },
);

export const cancelAssignment = action(z.object({ id: z.string() }), async ({ id }, { workspace, user }) => {
  const assignment = await load(workspace.id, id);
  if (assignment.status === "done" || assignment.status === "cancelled") throw new UserFacingError("This assignment is already closed.");
  await setAssignmentStatus(workspace.id, id, "cancelled", user.id);
  refresh(id);
  return null;
});

export const retry = action(z.object({ id: z.string() }), async ({ id }, { workspace }) => {
  const assignment = await load(workspace.id, id);
  if (assignment.working) throw new UserFacingError("Riavelon is already working on this.");
  if (assignment.status === "done" || assignment.status === "review") throw new UserFacingError("This work is already handed in. Request changes instead.");
  await retryAssignment(workspace.id, id);
  refresh(id);
  return null;
});
