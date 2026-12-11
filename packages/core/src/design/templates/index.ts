import type { BrandKit } from "../../domain";
import { getPreset, type DesignDocument, type DesignElement, type DesignPreset } from "../types";
import { boldAnnouncement, eventPoster, flashSale, launchDay, productSpotlight } from "./marketing";
import { bigStat, statementQuote, testimonial, tipsCover, tipsList } from "./editorial";
import { boldThumbnail, minimalPhoto, seasonalGreeting, weAreHiring } from "./lifestyle";
import { uid } from "./kit";
import type { DesignTemplate, Slots } from "./types";

export type { DesignTemplate, TemplateCategory, TemplateSlot, TemplateSlotKind, Slots } from "./types";
export { decor, frameOf, type Frame, type Layout } from "./kit";

export const DESIGN_TEMPLATES: DesignTemplate[] = [
  boldAnnouncement,
  flashSale,
  launchDay,
  productSpotlight,
  eventPoster,
  statementQuote,
  tipsCover,
  tipsList,
  testimonial,
  bigStat,
  weAreHiring,
  minimalPhoto,
  seasonalGreeting,
  boldThumbnail,
];

export function getTemplate(id: string) {
  return DESIGN_TEMPLATES.find((t) => t.id === id);
}

export class DesignTemplateError extends Error {}

function cleanSlots(template: DesignTemplate, values: Slots, trim = true): Slots {
  const out: Slots = {};
  for (const slot of template.slots) {
    const raw = values[slot.key];
    if (raw === undefined) continue;
    const value = trim && slot.kind === "text" ? raw.trim() : raw;
    out[slot.key] = slot.maxLength ? value.slice(0, slot.maxLength) : value;
  }
  return out;
}

function resolvePreset(preset: string | DesignPreset) {
  const found = typeof preset === "string" ? getPreset(preset) : preset;
  if (!found) throw new DesignTemplateError(`Unknown design size "${String(preset)}".`);
  return found;
}

/** Builds a new design from a template. Missing slots fall back to the template's defaults; with `blankText`, optional text slots stay empty instead of showing sample copy. */
export function createFromTemplate(templateId: string, preset: string | DesignPreset, slots: Slots, kit: BrandKit, options: { blankText?: boolean } = {}): DesignDocument {
  const template = getTemplate(templateId);
  if (!template) throw new DesignTemplateError(`Unknown template "${templateId}".`);
  const size = resolvePreset(preset);
  const values = cleanSlots(template, slots);
  const merged = Object.fromEntries(template.slots.map((s) => [s.key, values[s.key] ?? (options.blankText && s.kind === "text" && !s.required ? "" : s.default)]));
  return { ...template.build(size, merged, kit), source: { templateId, preset: size.id, slots: merged } };
}

/** Re-lays the design out from its template with some slots changed. Manual edits are discarded. */
export function rebuildDesign(doc: DesignDocument, slotPatch: Slots, kit: BrandKit, preset?: string): DesignDocument {
  if (!doc.source) throw new DesignTemplateError("This design was not made from a template, so it cannot be rebuilt.");
  const size: string | DesignPreset = preset ?? getPreset(doc.source.preset) ?? { id: doc.source.preset, label: "Custom", group: "Social", width: doc.width, height: doc.height };
  return createFromTemplate(doc.source.templateId, size, { ...doc.source.slots, ...slotPatch }, kit);
}

/**
 * Swaps text and images in place, keeping manual edits to layout and style.
 * Color slots need a rebuild, so they are only recorded in the source.
 */
export function fillSlots(doc: DesignDocument, slotPatch: Slots): DesignDocument {
  const template = doc.source ? getTemplate(doc.source.templateId) : undefined;
  const patch = template ? cleanSlots(template, slotPatch, false) : slotPatch;
  const kindOf = (key: string) => template?.slots.find((s) => s.key === key)?.kind;
  const elements = doc.elements.map((el): DesignElement => {
    if (!el.slot || !(el.slot in patch)) return el;
    const value = patch[el.slot];
    if (el.type === "text") return { ...el, text: value };
    if (el.type === "image") return { ...el, assetId: value || undefined };
    if (el.type === "rect" && kindOf(el.slot) === "image" && value) {
      const { fill: _fill, type: _type, ...rest } = el;
      return { ...rest, id: uid(), type: "image", assetId: value, fit: "cover" };
    }
    return el;
  });
  return { ...doc, elements, source: doc.source && { ...doc.source, slots: { ...doc.source.slots, ...patch } } };
}

export function blankDesign(preset: string | DesignPreset): DesignDocument {
  const size = resolvePreset(preset);
  return { version: 1, width: size.width, height: size.height, background: "$light", elements: [] };
}
