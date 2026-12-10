import type { BrandKit } from "../../domain";
import type { DesignDocument, DesignPreset } from "../types";
import { frameOf, type Frame } from "./kit";

export type TemplateSlotKind = "text" | "image" | "color";

export type TemplateSlot = {
  key: string;
  label: string;
  kind: TemplateSlotKind;
  /** Text, an asset id (image) or a color / brand token (color). Empty image = brand gradient placeholder. */
  default: string;
  required?: boolean;
  maxLength?: number;
  multiline?: boolean;
  hint?: string;
};

export type TemplateCategory =
  | "announcement"
  | "promo"
  | "quote"
  | "event"
  | "product"
  | "tips"
  | "testimonial"
  | "hiring"
  | "stat"
  | "launch"
  | "photo"
  | "holiday"
  | "thumbnail";

export type Slots = Record<string, string>;

export type DesignTemplate = {
  id: string;
  name: string;
  description: string;
  category: TemplateCategory;
  slots: TemplateSlot[];
  build: (preset: Pick<DesignPreset, "width" | "height">, slots: Slots, kit: BrandKit) => DesignDocument;
};

export function defineTemplate(spec: Omit<DesignTemplate, "build"> & { layout: (f: Frame, s: Slots, kit: BrandKit) => DesignDocument }): DesignTemplate {
  const { layout, ...meta } = spec;
  return {
    ...meta,
    build: (preset, slots, kit) => {
      const s: Slots = {};
      for (const slot of meta.slots) s[slot.key] = slots[slot.key] ?? slot.default;
      return layout(frameOf(preset), s, kit);
    },
  };
}
