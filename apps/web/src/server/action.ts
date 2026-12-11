import "server-only";
import { z } from "zod";
import { logger } from "@riavelon/core/logger";
import { fail, ok, type ActionResult } from "@/lib/result";
import { AccessError, superAdminAction, workspaceAction, type Role, type WorkspaceContext } from "./session";

export class UserFacingError extends Error {}

/** Rethrows a Better Auth API error as a message the user can read. */
export function authError(error: unknown, fallback: string): never {
  const message = error && typeof error === "object" && "body" in error ? (error as { body?: { message?: string } }).body?.message : undefined;
  throw new UserFacingError(message || (error instanceof Error && error.message) || fallback);
}

function handleError(error: unknown): ActionResult<never> {
  if (error instanceof AccessError || error instanceof UserFacingError) return fail(error.message);
  if (error && typeof error === "object" && "digest" in error) throw error;
  logger.error({ err: error }, "server action failed");
  return fail("Something went wrong. Please try again.");
}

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
      return handleError(error);
    }
  };
}

type AdminContext = Awaited<ReturnType<typeof superAdminAction>>;

/** Same contract as action(), for the platform-wide super admin console. */
export function adminAction<S extends z.ZodType, R>(schema: S, handler: (input: z.infer<S>, session: AdminContext) => Promise<R>) {
  return async (raw: z.input<S>): Promise<ActionResult<R>> => {
    try {
      const session = await superAdminAction();
      const parsed = schema.safeParse(raw);
      if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input");
      return ok(await handler(parsed.data, session));
    } catch (error) {
      return handleError(error);
    }
  };
}
