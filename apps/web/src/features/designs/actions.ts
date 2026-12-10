"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logActivity } from "@riavelon/core/activity";
import { blankDesign, createFromTemplate, DesignDocumentSchema, DesignTemplateError, getPreset } from "@riavelon/core/design";
import { createDesign, deleteDesign, getDesign, queueDesignRender, updateDesign } from "@riavelon/core/repos/designs";
import { action, UserFacingError } from "@/server/action";
import { getBrandKit } from "./queries";

const Id = z.string().min(1).max(64);
const Name = z.string().trim().min(1, "Give the design a name").max(120);
const MAX_DOCUMENT_BYTES = 1_500_000;

async function requireDesign(workspaceId: string, id: string) {
  const design = await getDesign(workspaceId, id);
  if (!design) throw new UserFacingError("This design no longer exists.");
  return design;
}

export const createDesignAction = action(
  z.object({ name: Name, preset: z.string().max(64), templateId: z.string().max(64).optional(), slots: z.record(z.string(), z.string().max(5000)).optional() }),
  async ({ name, preset, templateId, slots }, { workspace, user }) => {
    const size = getPreset(preset);
    if (!size) throw new UserFacingError("Choose a design size.");
    let document;
    try {
      document = templateId ? createFromTemplate(templateId, size, slots ?? {}, await getBrandKit(workspace.id)) : blankDesign(size);
    } catch (error) {
      if (error instanceof DesignTemplateError) throw new UserFacingError(error.message);
      throw error;
    }
    const row = await createDesign(workspace.id, { name, preset: size.id, document, createdBy: "owner" });
    await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "created", subjectType: "design", subjectId: row.id, summary: `Created design “${name}”` });
    revalidatePath("/studio");
    return { id: row.id };
  },
);

export const saveDesign = action(
  z.object({ id: Id, document: DesignDocumentSchema, preset: z.string().max(64).optional() }),
  async ({ id, document, preset }, { workspace }) => {
    if (JSON.stringify(document).length > MAX_DOCUMENT_BYTES) throw new UserFacingError("This design is too large to save. Remove some elements and try again.");
    if (preset && !getPreset(preset)) throw new UserFacingError("Unknown design size.");
    const row = await updateDesign(workspace.id, id, { document, ...(preset ? { preset } : {}) });
    if (!row) throw new UserFacingError("This design no longer exists.");
    return { updatedAt: row.updatedAt.toISOString() };
  },
);

export const renameDesign = action(z.object({ id: Id, name: Name }), async ({ id, name }, { workspace }) => {
  const row = await updateDesign(workspace.id, id, { name });
  if (!row) throw new UserFacingError("This design no longer exists.");
  revalidatePath("/studio");
  return { name: row.name };
});

export const duplicateDesign = action(z.object({ id: Id }), async ({ id }, { workspace, user }) => {
  const source = await requireDesign(workspace.id, id);
  const row = await createDesign(workspace.id, { name: `${source.name} (copy)`.slice(0, 120), preset: source.preset, document: source.document, createdBy: "owner" });
  await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "duplicated", subjectType: "design", subjectId: row.id, summary: `Duplicated design “${source.name}”` });
  revalidatePath("/studio");
  return { id: row.id };
});

export const removeDesign = action(z.object({ id: Id }), async ({ id }, { workspace, user }) => {
  const design = await requireDesign(workspace.id, id);
  await deleteDesign(workspace.id, id);
  await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "deleted", subjectType: "design", subjectId: id, summary: `Deleted design “${design.name}”` });
  revalidatePath("/studio");
  return null;
});

export const requestDesignRender = action(z.object({ id: Id }), async ({ id }, { workspace }) => {
  await requireDesign(workspace.id, id);
  const requestedAt = new Date().toISOString();
  await queueDesignRender(workspace.id, id);
  return { requestedAt };
});

export const getDesignRenderState = action(z.object({ id: Id }), async ({ id }, { workspace }) => {
  const design = await requireDesign(workspace.id, id);
  return { renderAssetId: design.renderAssetId, renderedAt: design.renderedAt?.toISOString() ?? null };
});
