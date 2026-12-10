import type { Metadata } from "next";
import { verifyRenderToken } from "@riavelon/core/render-token";
import { getDesign } from "@riavelon/core/repos/designs";
import { getBrandKit } from "@/features/designs/queries";
import { DesignRenderer, RenderFailure } from "./renderer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Render", robots: { index: false, follow: false } };

/** Headless export target: the worker opens this with a signed token and captures #riavelon-render. */
export default async function RenderDesignPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ token?: string }> }) {
  const [{ id }, { token }] = await Promise.all([params, searchParams]);
  const target = token ? await verifyRenderToken(token) : null;
  if (!token || !target || target.kind !== "design" || target.id !== id) return <RenderFailure message="Invalid or expired render token" />;
  const design = await getDesign(target.workspaceId, id);
  if (!design) return <RenderFailure message="Design not found" />;
  const kit = await getBrandKit(target.workspaceId);
  return <DesignRenderer document={design.document} kit={kit} token={token} />;
}
