"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { markInboxRead } from "@riavelon/core/repos/inbox";
import { action } from "@/server/action";

export const markRead = action(z.object({ id: z.string().optional() }), async ({ id }, { workspace }) => {
  await markInboxRead(workspace.id, id);
  revalidatePath("/", "layout");
  return null;
});
