import "server-only";
import { z } from "zod";
import { logger } from "@riavelon/core/logger";
import { fail, ok, type ActionResult } from "@/lib/result";
import { AccessError, workspaceAction, type Role, type WorkspaceContext } from "./session";

export class UserFacingError extends Error {}

/** Wraps a server action: auth + workspace + role check, zod validation, uniform errors. */
export function action<S extends z.ZodType, R>(
  schema: S,
  handler: (input: z.infer<S>, ctx: WorkspaceContext) => Promise<R>,
  options: { roles?: Role[] } = {},
) {
  return async (raw: z.input<S>): Promise<ActionResult<R>> => {
    try {
      const ctx = await workspaceAction(options.roles);
      const parsed = schema.safeParse(raw);
      if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input");
      return ok(await handler(parsed.data, ctx));
    } catch (error) {
      if (error instanceof AccessError || error instanceof UserFacingError) return fail(error.message);
      if (error && typeof error === "object" && "digest" in error) throw error;
      logger.error({ err: error }, "server action failed");
      return fail("Something went wrong. Please try again.");
    }
  };
}
