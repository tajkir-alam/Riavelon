import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { asc, eq } from "@riavelon/core/db/orm";
import { db, schema } from "@riavelon/core/db";
import { SUPER_ADMIN } from "@/lib/permissions";
import { auth, isMember } from "./auth";

export type Role = "owner" | "admin" | "member";

export type WorkspaceContext = {
  user: { id: string; name: string; email: string; image: string | null };
  workspace: { id: string; name: string; slug: string };
  role: Role;
};

export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

export async function requireSession() {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

const resolveWorkspace = cache(async (): Promise<WorkspaceContext | null> => {
  const session = await getSession();
  if (!session) return null;

  let membership = session.session.activeOrganizationId ? await isMember(session.user.id, session.session.activeOrganizationId) : null;
  membership ??= (await db.query.member.findFirst({ where: eq(schema.member.userId, session.user.id), orderBy: asc(schema.member.createdAt) })) ?? null;
  if (!membership) return null;

  const workspace = await db.query.organization.findFirst({ where: eq(schema.organization.id, membership.organizationId) });
  if (!workspace) return null;

  return {
    user: { id: session.user.id, name: session.user.name, email: session.user.email, image: session.user.image ?? null },
    workspace: { id: workspace.id, name: workspace.name, slug: workspace.slug },
    role: (["owner", "admin", "member"].includes(membership.role) ? membership.role : "member") as Role,
  };
});

/** Pages: redirects to login or workspace creation when missing. Super admins without a workspace land in the console. */
export async function requireWorkspace(): Promise<WorkspaceContext> {
  const session = await requireSession();
  const ctx = await resolveWorkspace();
  if (!ctx) redirect(isSuperAdmin(session) ? "/admin" : "/onboarding/workspace");
  return ctx;
}

export class AccessError extends Error {}

/** Server actions and route handlers: throws instead of redirecting. */
export async function workspaceAction(roles?: Role[]): Promise<WorkspaceContext> {
  const ctx = await resolveWorkspace();
  if (!ctx) throw new AccessError("You need to be signed in to a workspace.");
  if (roles && !roles.includes(ctx.role)) throw new AccessError("Only workspace owners and admins can do that.");
  return ctx;
}

type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>;

export const isSuperAdmin = (session: Session | null) => session?.user.role === SUPER_ADMIN;

/** Set while a super admin is signed in as someone else. */
export const impersonatorOf = (session: Session | null) => session?.session.impersonatedBy ?? null;

/** Super admin pages: sends everyone else back to their workspace. */
export async function requireSuperAdmin(): Promise<Session> {
  const session = await requireSession();
  if (!isSuperAdmin(session)) redirect("/");
  return session;
}

/** Super admin server actions: throws instead of redirecting. */
export async function superAdminAction(): Promise<Session> {
  const session = await getSession();
  if (!isSuperAdmin(session)) throw new AccessError("Only super admins can do that.");
  return session!;
}

export const canManage = (role: Role) => role === "owner" || role === "admin";
