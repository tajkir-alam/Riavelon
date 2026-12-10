import { z } from "zod";
import { logActivity } from "@riavelon/core/activity";
import { finalizeUpload } from "@riavelon/core/repos/assets";
import { AccessError, workspaceAction } from "@/server/session";
import { toAssetDTO } from "@/features/assets/dto";

const Body = z.object({
  width: z.number().int().positive().nullish(),
  height: z.number().int().positive().nullish(),
  duration: z.number().nonnegative().nullish(),
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { workspace, user } = await workspaceAction();
    const { id } = await params;
    const dims = Body.parse(await request.json().catch(() => ({})));
    const asset = await finalizeUpload(workspace.id, id, dims);
    await logActivity({ workspaceId: workspace.id, actor: "user", userId: user.id, verb: "uploaded", subjectType: "asset", subjectId: id, summary: `Uploaded ${asset.name}` });
    return Response.json(toAssetDTO(asset));
  } catch (error) {
    if (error instanceof AccessError) return Response.json({ error: error.message }, { status: 401 });
    return Response.json({ error: error instanceof Error ? error.message : "Upload failed" }, { status: 400 });
  }
}
