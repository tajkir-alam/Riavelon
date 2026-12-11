"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { and, eq, inArray, notInArray, sql } from "@riavelon/core/db/orm";
import { db, schema } from "@riavelon/core/db";
import { logger } from "@riavelon/core/logger";
import { adminAction, authError, UserFacingError } from "@/server/action";
import { auth } from "@/server/auth";

const UserId = z.object({ userId: z.string().min(1) });

function notSelf(userId: string, session: { user: { id: string } }, what: string) {
  if (userId === session.user.id) throw new UserFacingError(`You can't ${what} your own account.`);
}

async function call<T>(run: (h: Headers) => Promise<T>, fallback: string) {
  try {
    return await run(await headers());
  } catch (error) {
    authError(error, fallback);
  }
}

const refresh = () => revalidatePath("/admin", "layout");

/** Signs the super admin in as this user for up to an hour. The original session is kept and restored on stop. */
export const signInAsUser = adminAction(UserId, async ({ userId }, session) => {
  notSelf(userId, session, "sign in as");
  await call((h) => auth.api.impersonateUser({ body: { userId }, headers: h }), "Could not sign in as this user.");
  logger.info({ admin: session.user.id, target: userId }, "super admin started impersonation");
  return null;
});

export const setPlatformRole = adminAction(UserId.extend({ role: z.enum(["user", "superadmin"]) }), async ({ userId, role }, session) => {
  notSelf(userId, session, "change the role of");
  await call((h) => auth.api.setRole({ body: { userId, role }, headers: h }), "Could not change the role.");
  refresh();
  return null;
});

export const suspendUser = adminAction(
  UserId.extend({ reason: z.string().trim().max(200).optional(), days: z.number().int().min(0).max(3650).default(0) }),
  async ({ userId, reason, days }, session) => {
    notSelf(userId, session, "suspend");
    await call(
      (h) => auth.api.banUser({ body: { userId, banReason: reason || undefined, banExpiresIn: days ? days * 86_400 : undefined }, headers: h }),
      "Could not suspend the account.",
    );
    refresh();
    return null;
  },
);

export const restoreUser = adminAction(UserId, async ({ userId }) => {
  await call((h) => auth.api.unbanUser({ body: { userId }, headers: h }), "Could not restore the account.");
  refresh();
  return null;
});

export const setUserPassword = adminAction(UserId.extend({ password: z.string().min(8, "Use at least 8 characters.").max(128) }), async ({ userId, password }) => {
  await call((h) => auth.api.setUserPassword({ body: { userId, newPassword: password }, headers: h }), "Could not set the password.");
  await call((h) => auth.api.revokeUserSessions({ body: { userId }, headers: h }), "Password changed, but signing out their devices failed.");
  refresh();
  return null;
});

export const signOutEverywhere = adminAction(UserId, async ({ userId }, session) => {
  notSelf(userId, session, "sign out");
  await call((h) => auth.api.revokeUserSessions({ body: { userId }, headers: h }), "Could not sign the user out.");
  refresh();
  return null;
});

export const markEmailVerified = adminAction(UserId, async ({ userId }) => {
  await db.update(schema.user).set({ emailVerified: true }).where(eq(schema.user.id, userId));
  refresh();
  return null;
});

/** Deletes the account and every workspace where they are the only member. Shared workspaces stay. */
export const deleteUser = adminAction(UserId, async ({ userId }, session) => {
  notSelf(userId, session, "delete");
  const solo = await db
    .select({ id: schema.member.organizationId })
    .from(schema.member)
    .where(
      and(
        eq(schema.member.userId, userId),
        notInArray(
          schema.member.organizationId,
          db.select({ id: schema.member.organizationId }).from(schema.member).where(sql`${schema.member.userId} <> ${userId}`),
        ),
      ),
    );
  if (solo.length) await db.delete(schema.organization).where(inArray(schema.organization.id, solo.map((s) => s.id)));
  await call((h) => auth.api.removeUser({ body: { userId }, headers: h }), "Could not delete the account.");
  logger.warn({ admin: session.user.id, target: userId, workspaces: solo.length }, "super admin deleted a user");
  refresh();
  return { workspacesDeleted: solo.length };
});

export const deleteWorkspaceAsAdmin = adminAction(z.object({ workspaceId: z.string().min(1), confirm: z.string() }), async ({ workspaceId, confirm }, session) => {
  const ws = await db.query.organization.findFirst({ where: eq(schema.organization.id, workspaceId) });
  if (!ws) throw new UserFacingError("That workspace no longer exists.");
  if (confirm.trim() !== ws.name) throw new UserFacingError("Type the workspace name exactly to confirm.");
  await db.delete(schema.organization).where(eq(schema.organization.id, workspaceId));
  logger.warn({ admin: session.user.id, workspace: workspaceId }, "super admin deleted a workspace");
  refresh();
  return null;
});
