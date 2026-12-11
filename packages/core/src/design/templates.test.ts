import { describe, expect, it } from "vitest";
import type { BrandKit } from "../domain";
import { brandKitFrom, documentFonts, resolveColor, resolveDesignTokens } from "./tokens";
import { blankDesign, createFromTemplate, DESIGN_TEMPLATES, fillSlots, rebuildDesign } from "./templates";
import { DESIGN_PRESETS, FONT_FAMILIES, type DesignDocument, type Fill } from "./types";
import { DesignDocumentSchema } from "./schema";

const kit: BrandKit = brandKitFrom({
  colors: { primary: "#7C5CFF", secondary: "#22D3EE", accent: "#F472D0", dark: "#0B0B14", light: "#F8F8FC" },
  fonts: { heading: "Space Grotesk", body: "Inter" },
  logoAssetId: null,
  businessName: "Bloom Studio",
});
const withLogo: BrandKit = { ...kit, logoAssetId: "ast_logo" };

const fillColors = (fill: Fill) => (typeof fill === "string" ? [fill] : fill.stops.map((s) => s.color));

function styleColors(doc: DesignDocument) {
  const colors = [...fillColors(doc.background)];
  for (const el of doc.elements) {
    if (el.type === "text") colors.push(el.fill, ...(el.stroke ? [el.stroke] : []), ...(el.shadow ? [el.shadow.color] : []));
    if (el.type === "rect" || el.type === "ellipse") colors.push(...fillColors(el.fill), ...(el.stroke ? [el.stroke] : []), ...(el.shadow ? [el.shadow.color] : []));
    if (el.type === "image" && el.shadow) colors.push(el.shadow.color);
  }
  return colors;
}

describe("design templates", () => {
  it("has a broad, uniquely named library", () => {
    expect(DESIGN_TEMPLATES.length).toBeGreaterThanOrEqual(12);
    expect(new Set(DESIGN_TEMPLATES.map((t) => t.id)).size).toBe(DESIGN_TEMPLATES.length);
    expect(new Set(DESIGN_TEMPLATES.map((t) => t.category)).size).toBeGreaterThanOrEqual(12);
    for (const t of DESIGN_TEMPLATES) {
      expect(new Set(t.slots.map((s) => s.key)).size).toBe(t.slots.length);
    }
  });

  for (const template of DESIGN_TEMPLATES) {
    describe(template.id, () => {
      for (const preset of DESIGN_PRESETS) {
        it(`builds a valid ${preset.id} document`, () => {
          for (const brand of [kit, withLogo]) {
            const doc = createFromTemplate(template.id, preset.id, {}, brand);
            expect(doc.version).toBe(1);
            expect(doc.width).toBe(preset.width);
            expect(doc.height).toBe(preset.height);
            expect(doc.source).toMatchObject({ templateId: template.id, preset: preset.id });
            const parsed = DesignDocumentSchema.safeParse(doc);
            expect(parsed.success, parsed.error?.message).toBe(true);
            expect(doc.elements.length).toBeGreaterThan(2);
            expect(new Set(doc.elements.map((e) => e.id)).size).toBe(doc.elements.length);

            for (const el of doc.elements) {
              for (const n of [el.x, el.y, el.width, el.height, el.rotation, el.opacity]) expect(Number.isFinite(n)).toBe(true);
              expect(el.width).toBeGreaterThan(0);
              expect(el.height).toBeGreaterThan(0);
              if (el.type === "text") {
                expect(el.fontSize).toBeGreaterThan(4);
                const tolerance = 2;
                expect(el.x, `${el.name} x`).toBeGreaterThanOrEqual(-tolerance);
                expect(el.y, `${el.name} y`).toBeGreaterThanOrEqual(-tolerance);
                expect(el.x + el.width, `${el.name} right edge`).toBeLessThanOrEqual(preset.width + tolerance);
                expect(el.y + el.height, `${el.name} bottom edge`).toBeLessThanOrEqual(preset.height + tolerance);
              }
            }

            const resolved = resolveDesignTokens(doc, brand);
            for (const color of styleColors(resolved)) expect(color).not.toMatch(/\$/);
            for (const el of resolved.elements) {
              if (el.type === "svg") expect(el.markup).not.toMatch(/\$(primary|secondary|accent|dark|light)/);
              if (el.type === "image") expect(el.assetId).not.toBe("$logo");
            }
            for (const face of documentFonts(resolved)) expect(FONT_FAMILIES as readonly string[]).toContain(face.family);
          }
        });
      }

      it("fills every text slot with its value", () => {
        const values = Object.fromEntries(template.slots.filter((s) => s.kind === "text").map((s) => [s.key, `Value for ${s.key}`.slice(0, s.maxLength ?? 60).trim()]));
        const doc = createFromTemplate(template.id, "ig-square", values, kit);
        for (const [key, value] of Object.entries(values)) {
          expect(doc.elements.some((el) => el.type === "text" && el.slot === key && el.text === value), key).toBe(true);
        }
      });
    });
  }
});

describe("tokens", () => {
  it("resolves colors with and without alpha", () => {
    expect(resolveColor("$primary", kit.colors)).toBe("#7C5CFF");
    expect(resolveColor("$dark@0.5", kit.colors)).toBe("rgba(11, 11, 20, 0.5)");
    expect(resolveColor("#123456", kit.colors)).toBe("#123456");
  });

  it("resolves fonts and the logo", () => {
    const doc = createFromTemplate("bold-announcement", "ig-square", {}, withLogo);
    const resolved = resolveDesignTokens(doc, withLogo);
    expect(resolved.elements.find((e) => e.name === "Logo")).toMatchObject({ assetId: "ast_logo" });
    expect(resolved.elements.filter((e) => e.type === "text").every((e) => e.type === "text" && !e.fontFamily.startsWith("$"))).toBe(true);
  });

  it("keeps dollar prices in text untouched", () => {
    const doc = createFromTemplate("product-spotlight", "ig-square", { price: "$49" }, kit);
    const resolved = resolveDesignTokens(doc, kit);
    expect(resolved.elements.some((e) => e.type === "text" && e.text === "$49")).toBe(true);
  });
});

describe("rebuild and fill", () => {
  it("rebuilds with changed slots and a new size", () => {
    const doc = createFromTemplate("flash-sale", "ig-square", { discount: "20% off" }, kit);
    const next = rebuildDesign(doc, { discount: "60% off" }, kit, "story");
    expect(next.height).toBe(1920);
    expect(next.source?.slots.discount).toBe("60% off");
    expect(next.elements.some((e) => e.type === "text" && e.text === "60% off")).toBe(true);
  });

  it("fills slots in place, keeping manual edits and swapping photo placeholders for images", () => {
    const doc = createFromTemplate("event-poster", "ig-square", {}, kit);
    const moved = { ...doc, elements: doc.elements.map((e) => (e.slot === "title" ? { ...e, x: e.x + 40 } : e)) };
    const filled = fillSlots(moved, { title: "Night Market", photo: "ast_photo" });
    const title = filled.elements.find((e) => e.slot === "title");
    expect(title).toMatchObject({ text: "Night Market", x: moved.elements.find((e) => e.slot === "title")!.x });
    expect(filled.elements.find((e) => e.slot === "photo")).toMatchObject({ type: "image", assetId: "ast_photo" });
    expect(filled.source?.slots.title).toBe("Night Market");
  });

  it("refuses to rebuild designs without a template", () => {
    expect(() => rebuildDesign(blankDesign("ig-square"), {}, kit)).toThrow(/template/);
  });
});

describe("AI-filled templates", () => {
  const texts = (doc: DesignDocument) => doc.elements.flatMap((e) => (e.type === "text" ? [e.text] : []));

  it("keeps sample copy for the studio but leaves skipped optional text empty for the AI", () => {
    const studio = createFromTemplate("flash-sale", "ig-square", { discount: "$6" }, kit);
    expect(texts(studio)).toContain("WEEKEND40");

    const ai = createFromTemplate("flash-sale", "ig-square", { discount: "$6" }, kit, { blankText: true });
    expect(texts(ai)).not.toContain("WEEKEND40");
    expect(texts(ai)).not.toContain("Use code");
    expect(ai.elements.some((e) => e.name === "Promo code background")).toBe(false);
    expect(ai.source?.slots.code).toBe("");
  });

  it("never keeps empty text elements", () => {
    for (const t of DESIGN_TEMPLATES) {
      const doc = createFromTemplate(t.id, "ig-square", {}, kit, { blankText: true });
      expect(doc.elements.filter((e) => e.type === "text" && !e.text.trim())).toEqual([]);
    }
  });
});
