import { SignJWT, jwtVerify } from "jose";
import { env } from "./env";

export type RenderTarget = { kind: "design" | "video"; id: string; workspaceId: string };

const secret = () => new TextEncoder().encode(`riavelon-render:${env().AUTH_SECRET}`);

export function signRenderToken(target: RenderTarget, expiresInSeconds = 900) {
  return new SignJWT(target).setProtectedHeader({ alg: "HS256" }).setExpirationTime(`${expiresInSeconds}s`).sign(secret());
}

export async function verifyRenderToken(token: string): Promise<RenderTarget | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    const { kind, id, workspaceId } = payload as Partial<RenderTarget>;
    if ((kind === "design" || kind === "video") && typeof id === "string" && typeof workspaceId === "string") return { kind, id, workspaceId };
    return null;
  } catch {
    return null;
  }
}
