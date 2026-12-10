import { StaticCanvas } from "fabric";
import { documentFonts, nearestWeight, resolveDesignTokens, type DesignDocument } from "@riavelon/core/design";
import type { BrandKit } from "@riavelon/core/domain";
import { buildBackground, buildObject, ensureFont, type BuildContext } from "./objects";

export type RenderOptions = {
  /** Output pixels per design pixel. 1 = full resolution. */
  scale?: number;
  /** Signed token that lets the headless renderer read workspace assets without a session. */
  renderToken?: string;
  mode?: BuildContext["mode"];
};

export async function loadDesignFonts(doc: DesignDocument) {
  await Promise.all(documentFonts(doc).map((face) => ensureFont(face.family, nearestWeight(face.family, face.weight), face.italic)));
}

/**
 * Draws a design onto a canvas element. Editor previews, thumbnails, downloads and the headless
 * export renderer all go through here, so every output matches pixel for pixel.
 * Pass `kit` to resolve brand tokens, or null when the document is already resolved.
 */
export async function renderDesignToCanvas(target: HTMLCanvasElement, design: DesignDocument, kit: BrandKit | null, options: RenderOptions = {}): Promise<StaticCanvas> {
  const doc = kit ? resolveDesignTokens(design, kit) : design;
  const scale = options.scale ?? 1;
  const ctx: BuildContext = { mode: options.mode ?? "export", renderToken: options.renderToken };
  await loadDesignFonts(doc);
  const objects = await Promise.all(doc.elements.map((el) => buildObject(el, ctx)));
  const canvas = new StaticCanvas(target, {
    width: Math.round(doc.width * scale),
    height: Math.round(doc.height * scale),
    enableRetinaScaling: false,
    renderOnAddRemove: false,
  });
  canvas.setZoom(scale);
  canvas.add(buildBackground(doc.background, doc.width, doc.height), ...objects.filter((o) => o !== null));
  canvas.renderAll();
  return canvas;
}

let queue: Promise<unknown> = Promise.resolve();

/** Renders one design at a time so a grid of live thumbnails never freezes the page. */
function queued<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

export function renderDesignToDataUrl(design: DesignDocument, kit: BrandKit | null, maxSize = 480): Promise<string> {
  return queued(async () => {
    const scale = Math.min(1, maxSize / Math.max(design.width, design.height));
    const canvas = await renderDesignToCanvas(document.createElement("canvas"), design, kit, { scale, mode: "export" });
    try {
      return canvas.toDataURL({ format: "png", multiplier: 1 });
    } finally {
      void canvas.dispose();
    }
  });
}

export async function renderDesignToBlob(design: DesignDocument, kit: BrandKit | null, format: "png" | "jpeg" = "png"): Promise<Blob> {
  const canvas = await renderDesignToCanvas(document.createElement("canvas"), design, kit, { mode: "export" });
  try {
    const element = canvas.getElement();
    return await new Promise<Blob>((resolve, reject) =>
      element.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not encode the image"))), `image/${format}`, format === "jpeg" ? 0.92 : undefined),
    );
  } finally {
    void canvas.dispose();
  }
}
