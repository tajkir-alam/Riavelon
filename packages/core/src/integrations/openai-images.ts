import { storeAsset } from "../repos/assets";
import { recordUsage } from "../repos/usage";

export type ImageShape = "square" | "portrait" | "landscape";

const SIZES: Record<ImageShape, { size: string; width: number; height: number }> = {
  square: { size: "1024x1024", width: 1024, height: 1024 },
  portrait: { size: "1024x1536", width: 1024, height: 1536 },
  landscape: { size: "1536x1024", width: 1536, height: 1024 },
};

const COST_PER_IMAGE_USD = 0.063;

export class ImageGenerationError extends Error {}

export async function generateImage(workspaceId: string, apiKey: string, prompt: string, shape: ImageShape = "square") {
  const spec = SIZES[shape];
  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-image-1", prompt, size: spec.size, quality: "medium", n: 1 }),
    signal: AbortSignal.timeout(180_000),
  });
  if (!res.ok) {
    const detail = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new ImageGenerationError(detail?.error?.message ?? `Image generation failed (${res.status})`);
  }
  const data = (await res.json()) as { data: { b64_json: string }[] };
  const b64 = data.data[0]?.b64_json;
  if (!b64) throw new ImageGenerationError("The image service returned no image");
  const asset = await storeAsset(workspaceId, Buffer.from(b64, "base64"), {
    name: prompt.slice(0, 80),
    mime: "image/png",
    origin: "generated",
    width: spec.width,
    height: spec.height,
    tags: ["generated"],
  });
  await recordUsage(workspaceId, { provider: "openai", model: "gpt-image-1", purpose: "image_generation", units: 1, costUsd: COST_PER_IMAGE_USD });
  return asset;
}
