import { z } from "zod";
import { reserveUpload } from "@riavelon/core/repos/assets";
import { MAX_UPLOAD_BYTES } from "@riavelon/core/storage";
import { AccessError, workspaceAction } from "@/server/session";

const Body = z.object({
  name: z.string().trim().min(1).max(200),
  mime: z.string().min(3).max(100),
  size: z.number().int().positive().max(MAX_UPLOAD_BYTES, "Files can be up to 500 MB"),
});

export async function POST(request: Request) {
  try {
    const { workspace, user } = await workspaceAction();
    const parsed = Body.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
    const reservation = await reserveUpload(workspace.id, { ...parsed.data, origin: "upload", uploadedBy: user.id });
    return Response.json({ id: reservation.id, url: reservation.url, headers: reservation.headers });
  } catch (error) {
    if (error instanceof AccessError) return Response.json({ error: error.message }, { status: 401 });
    return Response.json({ error: error instanceof Error ? error.message : "Upload failed" }, { status: 400 });
  }
}
