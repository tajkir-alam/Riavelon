"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logActivity } from "@riavelon/core/activity";
import { ASSIGNMENT_TYPES } from "@riavelon/core/db/schema";
import { createResponsibility, deleteResponsibility, fireResponsibility, getResponsibility, updateResponsibility } from "@riavelon/core/repos/responsibilities";
import { action, UserFacingError } from "@/server/action";

const MANAGERS = { roles: ["owner" as const, "admin" as const] };

const Schedule = z.object({
  frequency: z.enum(["daily", "weekly", "monthly"]),
  weekdays: z.array(z.number().int().min(0).max(6)).max(7),
  dayOfMonth: z.number().int().min(1).max(31),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a valid time"),
});

const Input = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Give the duty a name").max(80),
  type: z.enum(ASSIGNMENT_TYPES),
  instruction: z.string().trim().min(10, "Describe what Riavelon should do each time (at least a sentence)").max(4000),
  schedule: Schedule.refine((s) => s.frequency !== "weekly" || s.weekdays.length > 0, "Pick at least one weekday"),
  enabled: z.boolean().default(true),
});

const done = () => revalidatePath("/responsibilities");

export const saveResponsibility = action(
  Input,
  async ({ id, ...input }, { workspace, user }) => {
    const row = id ? await updateResponsibility(workspace.id, id, input) : await createResponsibility(workspace.id, input);
    await logActivity({
      workspaceId: workspace.id,
      actor: "user",
      userId: user.id,
      verb: id ? "updated" : "created",
      subjectType: "responsibility",
      subjectId: row.id,
      summary: `${id ? "Updated" : "Added"} responsibility “${row.name}”`,
    });
    done();
    return { id: row.id };
  },
  MANAGERS,
);

export const toggleResponsibility = action(
  z.object({ id: z.string(), enabled: z.boolean() }),
  async ({ id, enabled }, { workspace }) => {
    await updateResponsibility(workspace.id, id, { enabled });
    done();
    return null;
  },
  MANAGERS,
);

export const runResponsibilityNow = action(
  z.object({ id: z.string() }),
  async ({ id }, { workspace, user }) => {
    const row = await getResponsibility(workspace.id, id);
    if (!row) throw new UserFacingError("This responsibility no longer exists.");
    const assignment = await fireResponsibility(row, true);
    await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "ran", subjectType: "responsibility", subjectId: id, summary: `Ran “${row.name}” now` });
    done();
    return { id: assignment.id, number: assignment.number };
  },
  MANAGERS,
);

export const removeResponsibility = action(
  z.object({ id: z.string() }),
  async ({ id }, { workspace, user }) => {
    const row = await getResponsibility(workspace.id, id);
    if (!row) return null;
    await deleteResponsibility(workspace.id, id);
    await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "deleted", subjectType: "responsibility", subjectId: id, summary: `Removed responsibility “${row.name}”` });
    done();
    return null;
  },
  MANAGERS,
);
