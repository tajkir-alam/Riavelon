import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";

/** Platform roles (user.role), separate from workspace roles (member.role). Shared by server and client auth. */
export const ac = createAccessControl(defaultStatements);

export const platformRoles = {
  user: ac.newRole({ user: [], session: [] }),
  superadmin: ac.newRole(adminAc.statements),
};

export type PlatformRole = keyof typeof platformRoles;

export const SUPER_ADMIN: PlatformRole = "superadmin";
