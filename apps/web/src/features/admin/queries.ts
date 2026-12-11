import "server-only";
import { and, asc, count, desc, eq, gt, gte, ilike, or, sql, type SQL } from "@riavelon/core/db/orm";
import { db, schema } from "@riavelon/core/db";
import { startOfMonth } from "@riavelon/core/repos/usage";

/** Platform-wide reads for the super admin console. Callers must check requireSuperAdmin() first. */

export const ADMIN_PAGE_SIZE = 25;

const { user, session, member, organization, assignments, posts, designs, videos, aiUsage, account } = schema;

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
const pattern = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export type PlatformStats = {
  users: number;
  newUsers7d: number;
  superAdmins: number;
  suspended: number;
  workspaces: number;
  activeSessions: number;
  assignments: number;
  postsPublished: number;
  designs: number;
  videos: number;
  aiSpendMonth: number;
};

export async function getPlatformStats(): Promise<PlatformStats> {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const one = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0;
  const [users, newUsers7d, superAdmins, suspended, workspaces, activeSessions, assignmentCount, postsPublished, designCount, videoCount, spend] = await Promise.all([
    one(db.select({ n: count() }).from(user)),
    one(db.select({ n: count() }).from(user).where(gte(user.createdAt, weekAgo))),
    one(db.select({ n: count() }).from(user).where(eq(user.role, "superadmin"))),
    one(db.select({ n: count() }).from(user).where(eq(user.banned, true))),
    one(db.select({ n: count() }).from(organization)),
    one(db.select({ n: count() }).from(session).where(gt(session.expiresAt, now))),
    one(db.select({ n: count() }).from(assignments)),
    one(db.select({ n: count() }).from(posts).where(eq(posts.status, "published"))),
    one(db.select({ n: count() }).from(designs)),
    one(db.select({ n: count() }).from(videos)),
    db.select({ n: sql<number>`coalesce(sum(${aiUsage.costUsd}), 0)::float` }).from(aiUsage).where(gte(aiUsage.createdAt, startOfMonth())),
  ]);
  return {
    users,
    newUsers7d,
    superAdmins,
    suspended,
    workspaces,
    activeSessions,
    assignments: assignmentCount,
    postsPublished,
    designs: designCount,
    videos: videoCount,
    aiSpendMonth: Math.round((spend[0]?.n ?? 0) * 100) / 100,
  };
}

export type AdminUserRow = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  role: string;
  banned: boolean;
  banReason: string | null;
  createdAt: string;
  lastActiveAt: string | null;
  lastUserAgent: string | null;
  workspaces: number;
};

export type UserFilter = "all" | "superadmin" | "suspended";

export async function listUsers({ q = "", filter = "all", page = 1 }: { q?: string; filter?: UserFilter; page?: number }) {
  const where: SQL[] = [];
  if (q.trim()) where.push(or(ilike(user.name, pattern(q.trim())), ilike(user.email, pattern(q.trim())))!);
  if (filter === "superadmin") where.push(eq(user.role, "superadmin"));
  if (filter === "suspended") where.push(eq(user.banned, true));
  const condition = where.length ? and(...where) : undefined;

  const lastSession = db
    .selectDistinctOn([session.userId], { userId: session.userId, updatedAt: session.updatedAt, userAgent: session.userAgent })
    .from(session)
    .orderBy(session.userId, desc(session.updatedAt))
    .as("last_session");
  const memberships = db.select({ userId: member.userId, n: count().as("n") }).from(member).groupBy(member.userId).as("memberships");

  const [rows, total] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        role: user.role,
        banned: user.banned,
        banReason: user.banReason,
        createdAt: user.createdAt,
        lastActiveAt: lastSession.updatedAt,
        lastUserAgent: lastSession.userAgent,
        workspaces: memberships.n,
      })
      .from(user)
      .leftJoin(lastSession, eq(lastSession.userId, user.id))
      .leftJoin(memberships, eq(memberships.userId, user.id))
      .where(condition)
      .orderBy(desc(user.createdAt))
      .limit(ADMIN_PAGE_SIZE)
      .offset((Math.max(1, page) - 1) * ADMIN_PAGE_SIZE),
    db.select({ n: count() }).from(user).where(condition),
  ]);

  return {
    total: total[0]?.n ?? 0,
    users: rows.map<AdminUserRow>((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      lastActiveAt: iso(r.lastActiveAt),
      workspaces: Number(r.workspaces ?? 0),
    })),
  };
}

export type AdminUserDetail = AdminUserRow & {
  banExpires: string | null;
  signInMethods: string[];
  memberships: { workspaceId: string; workspace: string; role: string; joinedAt: string; members: number }[];
  sessions: { id: string; createdAt: string; lastSeenAt: string; expiresAt: string; ipAddress: string | null; userAgent: string | null; impersonatedBy: string | null; active: boolean }[];
};

export async function getUserDetail(id: string): Promise<AdminUserDetail | null> {
  const row = await db.query.user.findFirst({ where: eq(user.id, id) });
  if (!row) return null;
  const now = new Date();
  const memberCount = db.select({ orgId: member.organizationId, n: count().as("n") }).from(member).groupBy(member.organizationId).as("member_count");
  const [memberships, sessions, accounts] = await Promise.all([
    db
      .select({ workspaceId: organization.id, workspace: organization.name, role: member.role, joinedAt: member.createdAt, members: memberCount.n })
      .from(member)
      .innerJoin(organization, eq(organization.id, member.organizationId))
      .leftJoin(memberCount, eq(memberCount.orgId, organization.id))
      .where(eq(member.userId, id))
      .orderBy(asc(member.createdAt)),
    db.select().from(session).where(eq(session.userId, id)).orderBy(desc(session.updatedAt)).limit(20),
    db.select({ providerId: account.providerId }).from(account).where(eq(account.userId, id)),
  ]);
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    emailVerified: row.emailVerified,
    role: row.role,
    banned: row.banned,
    banReason: row.banReason,
    banExpires: iso(row.banExpires),
    createdAt: row.createdAt.toISOString(),
    lastActiveAt: iso(sessions[0]?.updatedAt),
    lastUserAgent: sessions[0]?.userAgent ?? null,
    workspaces: memberships.length,
    signInMethods: accounts.map((a) => (a.providerId === "credential" ? "Email & password" : a.providerId)),
    memberships: memberships.map((m) => ({ ...m, joinedAt: m.joinedAt.toISOString(), members: Number(m.members ?? 0) })),
    sessions: sessions.map((s) => ({
      id: s.id,
      createdAt: s.createdAt.toISOString(),
      lastSeenAt: s.updatedAt.toISOString(),
      expiresAt: s.expiresAt.toISOString(),
      ipAddress: s.ipAddress,
      userAgent: s.userAgent,
      impersonatedBy: s.impersonatedBy,
      active: s.expiresAt > now,
    })),
  };
}

export type AdminWorkspaceRow = {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  owner: { id: string; name: string; email: string; role: string } | null;
  members: number;
  assignments: number;
  posts: number;
  aiSpendMonth: number;
};

export async function listWorkspaces({ q = "", page = 1 }: { q?: string; page?: number }) {
  const condition = q.trim() ? or(ilike(organization.name, pattern(q.trim())), ilike(organization.slug, pattern(q.trim()))) : undefined;
  const owners = db
    .selectDistinctOn([member.organizationId], { orgId: member.organizationId, id: user.id, name: user.name, email: user.email, role: user.role })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(eq(member.role, "owner"))
    .orderBy(member.organizationId, asc(member.createdAt))
    .as("owners");
  const memberCount = db.select({ orgId: member.organizationId, n: count().as("member_n") }).from(member).groupBy(member.organizationId).as("member_count");
  const assignmentCount = db.select({ wsId: assignments.workspaceId, n: count().as("assignment_n") }).from(assignments).groupBy(assignments.workspaceId).as("assignment_count");
  const postCount = db.select({ wsId: posts.workspaceId, n: count().as("post_n") }).from(posts).groupBy(posts.workspaceId).as("post_count");
  const spend = db
    .select({ wsId: aiUsage.workspaceId, n: sql<number>`sum(${aiUsage.costUsd})::float`.as("spend_n") })
    .from(aiUsage)
    .where(gte(aiUsage.createdAt, startOfMonth()))
    .groupBy(aiUsage.workspaceId)
    .as("spend");

  const [rows, total] = await Promise.all([
    db
      .select({
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        createdAt: organization.createdAt,
        ownerId: owners.id,
        ownerName: owners.name,
        ownerEmail: owners.email,
        ownerRole: owners.role,
        members: memberCount.n,
        assignments: assignmentCount.n,
        posts: postCount.n,
        spend: spend.n,
      })
      .from(organization)
      .leftJoin(owners, eq(owners.orgId, organization.id))
      .leftJoin(memberCount, eq(memberCount.orgId, organization.id))
      .leftJoin(assignmentCount, eq(assignmentCount.wsId, organization.id))
      .leftJoin(postCount, eq(postCount.wsId, organization.id))
      .leftJoin(spend, eq(spend.wsId, organization.id))
      .where(condition)
      .orderBy(desc(organization.createdAt))
      .limit(ADMIN_PAGE_SIZE)
      .offset((Math.max(1, page) - 1) * ADMIN_PAGE_SIZE),
    db.select({ n: count() }).from(organization).where(condition),
  ]);

  return {
    total: total[0]?.n ?? 0,
    workspaces: rows.map<AdminWorkspaceRow>((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      createdAt: r.createdAt.toISOString(),
      owner: r.ownerId ? { id: r.ownerId, name: r.ownerName!, email: r.ownerEmail!, role: r.ownerRole! } : null,
      members: Number(r.members ?? 0),
      assignments: Number(r.assignments ?? 0),
      posts: Number(r.posts ?? 0),
      aiSpendMonth: Math.round(Number(r.spend ?? 0) * 100) / 100,
    })),
  };
}

export type AdminWorkspaceDetail = {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  members: { userId: string; name: string; email: string; role: string; platformRole: string; banned: boolean; joinedAt: string }[];
};

export async function getWorkspaceDetail(id: string): Promise<AdminWorkspaceDetail | null> {
  const ws = await db.query.organization.findFirst({ where: eq(organization.id, id) });
  if (!ws) return null;
  const members = await db
    .select({ userId: user.id, name: user.name, email: user.email, role: member.role, platformRole: user.role, banned: user.banned, joinedAt: member.createdAt })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(eq(member.organizationId, id))
    .orderBy(asc(member.createdAt));
  return {
    id: ws.id,
    name: ws.name,
    slug: ws.slug,
    createdAt: ws.createdAt.toISOString(),
    members: members.map((m) => ({ ...m, joinedAt: m.joinedAt.toISOString() })),
  };
}
