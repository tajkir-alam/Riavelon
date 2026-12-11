import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { getAssets } from "../../repos/assets";
import { addDeliverables } from "../../repos/assignments";
import { createDesign, getDesign, queueDesignRender, updateDesign } from "../../repos/designs";
import { COLOR_TOKENS, createFromTemplate, DESIGN_PRESETS, DESIGN_TEMPLATES, fillSlots, getPreset, getTemplate, rebuildDesign, type DesignTemplate, type Slots } from "../../design";
import { defineTool, requireAssignment, ToolError, type AgentContext } from "../tool";
import type { ToolOutput } from "../provider";
import { viewAsset } from "./media";

const RENDER_WAIT_MS = 90_000;
const HEX = /^#[0-9a-f]{6}$/i;

const catalog = DESIGN_TEMPLATES.map((t) => {
  const slots = t.slots
    .map((s) => `${s.key} (${s.kind}${s.maxLength ? `, ≤${s.maxLength} chars` : ""}${s.required ? ", required" : ""}${s.hint ? `: ${s.hint}` : ""})`)
    .join("; ");
  return `- ${t.id}: ${t.description} Slots: ${slots}`;
}).join("\n");

const sizes = DESIGN_PRESETS.map((p) => `${p.id} (${p.label}, ${p.width}×${p.height})`).join(", ");

const designGuide = `Designs are built from brand templates: pick a template, a size and fill its slots. Optional text slots you leave out stay empty, so fill every one you want shown, using only facts from the brief and handbook. Text slots take copy, image slots take an image assetId from the library (empty = brand gradient), color slots take a brand token (${COLOR_TOKENS.join(", ")}) or a hex colour. Brand colours, fonts and logo are applied automatically. Write short, punchy copy that fits the character limits; posters are read in a second.

Templates:
${catalog}

Sizes: ${sizes}.`;

const slotsSchema = z.record(z.string(), z.string()).describe("Slot values by slot key");

async function validateSlots(ctx: AgentContext, template: DesignTemplate, slots: Slots, creating: boolean) {
  const byKey = new Map(template.slots.map((s) => [s.key, s]));
  const problems: string[] = [];
  for (const [key, value] of Object.entries(slots)) {
    const slot = byKey.get(key);
    if (!slot) problems.push(`Unknown slot "${key}"; ${template.id} has ${template.slots.map((s) => s.key).join(", ")}.`);
    else if (slot.kind === "text" && slot.maxLength && value.trim().length > slot.maxLength) problems.push(`"${key}" is ${value.trim().length} characters; the limit is ${slot.maxLength}. Shorten it.`);
    else if (slot.kind === "color" && value && !HEX.test(value) && !(COLOR_TOKENS as readonly string[]).includes(value)) problems.push(`"${key}" must be a brand token or a #rrggbb colour.`);
  }
  if (creating) for (const slot of template.slots) if (slot.required && !slots[slot.key]?.trim()) problems.push(`"${slot.key}" is required.`);

  const imageIds = template.slots.filter((s) => s.kind === "image" && slots[s.key]).map((s) => slots[s.key]);
  const found = new Map((await getAssets(ctx.workspaceId, imageIds)).map((a) => [a.id, a]));
  for (const id of imageIds) {
    const asset = found.get(id);
    if (!asset) problems.push(`Unknown image assetId ${id}.`);
    else if (asset.kind !== "image") problems.push(`Asset ${id} is a ${asset.kind}, not an image.`);
  }
  if (problems.length) throw new ToolError(problems.join(" "));
}

function templateFor(id: string) {
  const template = getTemplate(id);
  if (!template) throw new ToolError(`Unknown templateId "${id}".`);
  return template;
}

async function renderAndShow(ctx: AgentContext, designId: string): Promise<ToolOutput> {
  const since = Date.now();
  await queueDesignRender(ctx.workspaceId, designId);
  while (Date.now() - since < RENDER_WAIT_MS) {
    await sleep(1500, undefined, { signal: ctx.signal });
    const design = await getDesign(ctx.workspaceId, designId);
    if (design?.renderAssetId && design.renderedAt && design.renderedAt.getTime() >= since) {
      const view = await viewAsset(ctx.workspaceId, design.renderAssetId);
      return [{ type: "text", text: `designId ${designId}, rendered as image asset ${design.renderAssetId} (usable as an image scene in create_video). Check it critically: legibility, text overflow, crop of the photo, balance. Fix with update_design if anything is off.` }, ...view];
    }
  }
  return `designId ${designId}. The render is still in progress; it will be ready shortly. Use view_design to check it.`;
}

export const createDesignTool = defineTool({
  name: "create_design",
  description: `Create an on-brand graphic (post image, poster, story, thumbnail, banner) as a deliverable of this assignment and render it. Returns the rendered image so you can check it. Attach it to a post with create_post designId.\n\n${designGuide}`,
  schema: z.object({
    templateId: z.string(),
    size: z.string().describe("A size id, e.g. ig-portrait"),
    name: z.string().min(3).max(100).describe("Internal name, e.g. 'Spring sale poster'"),
    slots: slotsSchema,
  }),
  run: async ({ templateId, size, name, slots }, ctx) => {
    const a = requireAssignment(ctx);
    const template = templateFor(templateId);
    if (!getPreset(size)) throw new ToolError(`Unknown size "${size}".`);
    await validateSlots(ctx, template, slots, true);
    const document = createFromTemplate(templateId, size, slots, ctx.kit, { blankText: true });
    const design = await createDesign(ctx.workspaceId, { name, preset: size, document, createdBy: "riavelon", assignmentId: a.id });
    await addDeliverables(ctx.workspaceId, a.id, [{ kind: "design", id: design.id, title: name }]);
    return renderAndShow(ctx, design.id);
  },
});

export const updateDesignTool = defineTool({
  name: "update_design",
  description: "Revise a template-based design: pass only the slots to change, and optionally a new size or name. Changing text or images keeps any manual layout edits; changing a colour slot or the size re-lays the design out from its template. Returns the new render.",
  schema: z.object({ designId: z.string(), slots: slotsSchema.optional(), size: z.string().optional(), name: z.string().min(3).max(100).optional() }),
  run: async ({ designId, slots = {}, size, name }, ctx) => {
    const a = requireAssignment(ctx);
    const design = await getDesign(ctx.workspaceId, designId);
    if (!design) throw new ToolError("Unknown designId.");
    const source = design.document.source;
    if (!source) throw new ToolError("This design was built by hand in the studio, so it can't be changed through slots. Create a new design instead.");
    const template = templateFor(source.templateId);
    if (size && !getPreset(size)) throw new ToolError(`Unknown size "${size}".`);
    await validateSlots(ctx, template, slots, false);

    const placed = new Set(design.document.elements.map((e) => e.slot).filter(Boolean));
    const relayout = (size && size !== source.preset) || template.slots.some((s) => s.key in slots && (s.kind === "color" || !placed.has(s.key)));
    const document = relayout ? rebuildDesign(design.document, slots, ctx.kit, size) : fillSlots(design.document, slots);
    await updateDesign(ctx.workspaceId, designId, { document, ...(size ? { preset: size } : {}), ...(name ? { name } : {}) });
    await addDeliverables(ctx.workspaceId, a.id, [{ kind: "design", id: designId, title: name ?? design.name }]);
    return renderAndShow(ctx, designId);
  },
});

export const viewDesignTool = defineTool({
  name: "view_design",
  description: "Look at the latest render of a design (yours or one from the studio) to judge it or to reuse its style.",
  schema: z.object({ designId: z.string() }),
  run: async ({ designId }, ctx) => {
    const design = await getDesign(ctx.workspaceId, designId);
    if (!design) throw new ToolError("Unknown designId.");
    if (!design.renderAssetId) return renderAndShow(ctx, designId);
    return [{ type: "text", text: `Image asset ${design.renderAssetId}` }, ...(await viewAsset(ctx.workspaceId, design.renderAssetId))];
  },
});

export const DESIGN_TOOLS = [createDesignTool, updateDesignTool, viewDesignTool];
