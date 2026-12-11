import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin, organization } from "better-auth/plugins";
import { and, asc, eq, ne } from "@riavelon/core/db/orm";
import { db, schema } from "@riavelon/core/db";
import { emailLayout, sendEmail } from "@riavelon/core/email";
import { env } from "@riavelon/core/env";
import { ac, platformRoles, SUPER_ADMIN } from "@/lib/permissions";

export const auth = betterAuth({
  appName: "Riavelon",
  baseURL: env().APP_URL,
  secret: env().AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
      organization: schema.organization,
      member: schema.member,
      invitation: schema.invitation,
      rateLimit: schema.rateLimit,
    },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Reset your Riavelon password",
        text: `Hi ${user.name},\n\nReset your password: ${url}\n\nIf you didn't ask for this, ignore this email.`,
        html: emailLayout("Reset your password", [`Hi ${user.name},`, "Someone (hopefully you) asked to reset your Riavelon password. The link expires in one hour."], { label: "Choose a new password", url }),
      });
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },
  rateLimit: { enabled: true, storage: "database", window: 60, max: 100 },
  advanced: { database: { generateId: () => crypto.randomUUID() } },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => ({
          data: { ...user, role: env().RIAVELON_SUPER_ADMINS.includes(user.email.toLowerCase()) ? SUPER_ADMIN : "user" },
        }),
      },
    },
    session: {
      create: {
        before: async (session) => {
          await promoteListedSuperAdmin(session.userId);
          const first = await db.query.member.findFirst({
            where: eq(schema.member.userId, session.userId),
            orderBy: asc(schema.member.createdAt),
          });
          return { data: { ...session, activeOrganizationId: first?.organizationId ?? null } };
        },
      },
    },
  },
  plugins: [
    organization({
      creatorRole: "owner",
      organizationLimit: 10,
      membershipLimit: 50,
      invitationExpiresIn: 60 * 60 * 24 * 7,
      sendInvitationEmail: async ({ id, email, organization: org, inviter }) => {
        const url = `${env().APP_URL}/invite/${id}`;
        await sendEmail({
          to: email,
          subject: `${inviter.user.name} invited you to ${org.name} on Riavelon`,
          text: `${inviter.user.name} invited you to join ${org.name} on Riavelon.\n\nAccept: ${url}`,
          html: emailLayout(`Join ${org.name} on Riavelon`, [`${inviter.user.name} invited you to manage Riavelon, ${org.name}'s AI creative employee, together.`], { label: "Accept invitation", url }),
        });
      },
    }),
    admin({
      ac,
      roles: platformRoles,
      defaultRole: "user",
      adminRoles: [SUPER_ADMIN],
      impersonationSessionDuration: 60 * 60,
      bannedUserMessage: "This account has been suspended. Contact support if you think this is a mistake.",
    }),
    nextCookies(),
  ],
});

/** Emails in RIAVELON_SUPER_ADMINS become super admins on their next sign-in, so the list also works for existing accounts. */
async function promoteListedSuperAdmin(userId: string) {
  const listed = env().RIAVELON_SUPER_ADMINS;
  if (!listed.length) return;
  const row = await db.query.user.findFirst({ where: eq(schema.user.id, userId), columns: { email: true } });
  if (row && listed.includes(row.email.toLowerCase())) {
    await db.update(schema.user).set({ role: SUPER_ADMIN }).where(and(eq(schema.user.id, userId), ne(schema.user.role, SUPER_ADMIN)));
  }
}

export async function isMember(userId: string, workspaceId: string) {
  const row = await db.query.member.findFirst({
    where: and(eq(schema.member.userId, userId), eq(schema.member.organizationId, workspaceId)),
  });
  return row ?? null;
}
