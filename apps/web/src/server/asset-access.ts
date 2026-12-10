import "server-only";
import { verifyRenderToken } from "@riavelon/core/render-token";
import { workspaceAction } from "./session";

/** Session users, or the renderer with a signed render token, may read workspace assets. */
export async function resolveAssetReader(request: Request): Promise<string | null> {
  const token = new URL(request.url).searchParams.get("rt");
  if (token) {
    const target = await verifyRenderToken(token);
    return target?.workspaceId ?? null;
  }
  try {
    return (await workspaceAction()).workspace.id;
  } catch {
    return null;
  }
}
