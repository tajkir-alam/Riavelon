import { logActivity } from "@riavelon/core/activity";
import { logger } from "@riavelon/core/logger";
import type { JobPayload, JOBS } from "@riavelon/core/queue";
import { signRenderToken } from "@riavelon/core/render-token";
import { storeAsset } from "@riavelon/core/repos/assets";
import { getDesign, updateDesign } from "@riavelon/core/repos/designs";
import { decodeDataUrl, renderPageUrl, withRenderPage } from "../render/browser";

export async function renderDesignJob({ workspaceId, designId }: JobPayload<typeof JOBS.designRender>, signal: AbortSignal): Promise<void> {
  const design = await getDesign(workspaceId, designId);
  if (!design) return void logger.warn({ designId }, "design render skipped: design no longer exists");

  const { width, height } = design.document;
  const token = await signRenderToken({ kind: "design", id: designId, workspaceId }, 600);
  const jpeg = await withRenderPage(renderPageUrl("design", designId, token), { viewport: { width, height }, signal, readyTimeoutMs: 60_000 }, async (page) => {
    const dataUrl = await page.evaluate(() => {
      const el = document.getElementById("riavelon-render");
      return el instanceof HTMLCanvasElement ? el.toDataURL("image/jpeg", 0.92) : null;
    });
    return dataUrl ? decodeDataUrl(dataUrl) : page.locator("#riavelon-render").screenshot({ type: "jpeg", quality: 92 });
  });

  const asset = await storeAsset(workspaceId, jpeg, {
    name: `${design.name}.jpg`,
    mime: "image/jpeg",
    origin: "render",
    width,
    height,
    tags: ["design"],
  });
  await updateDesign(workspaceId, designId, { renderAssetId: asset.id, renderedAt: new Date() });
  await logActivity({ workspaceId, actor: "system", verb: "rendered", subjectType: "design", subjectId: designId, summary: `Exported “${design.name}” as JPEG` });
}
