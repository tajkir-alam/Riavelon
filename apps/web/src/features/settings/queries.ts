import "server-only";
import { and, asc, desc, eq, gt } from "@riavelon/core/db/orm";
import { db, schema } from "@riavelon/core/db";
import { maskSecret } from "@riavelon/core/crypto";
import { availableProviders, CLAUDE_MODEL, platformKeys, resolveAiKey } from "@riavelon/core/ai/keys";
import { env } from "@riavelon/core/env";
import { monthSpend } from "@riavelon/core/repos/usage";
import { getTools, type AiProviderId } from "@riavelon/core/settings";

export type KeyStatus = { set: boolean; masked: string | null };

export type ToolsView = {
  anthropic: KeyStatus;
  gemini: KeyStatus;
  pexels: KeyStatus;
  openai: KeyStatus;
  ai: { active: AiProviderId | null; source: "workspace" | "platform" | null; available: AiProviderId[]; models: Record<AiProviderId, string> };
  platformAi: Record<AiProviderId, boolean>;
  monthlyBudgetUsd: number;
  webResearch: boolean;
  imageGeneration: boolean;
  spentThisMonth: number;
};

const status = (value?: string): KeyStatus => ({ set: Boolean(value), masked: value ? maskSecret(value) : null });

export async function getToolsView(workspaceId: string): Promise<ToolsView> {
  const [tools, spent] = await Promise.all([getTools(workspaceId), monthSpend(workspaceId)]);
  const shared = platformKeys();
  const active = resolveAiKey(tools);
  return {
    anthropic: status(tools.anthropicKey),
    gemini: status(tools.geminiKey),
    pexels: status(tools.pexelsKey),
    openai: status(tools.openaiKey),
    ai: { active: active?.provider ?? null, source: active?.source ?? null, available: availableProviders(tools), models: { anthropic: CLAUDE_MODEL, gemini: env().GEMINI_MODEL } },
    platformAi: { anthropic: Boolean(shared.anthropic), gemini: Boolean(shared.gemini) },
    monthlyBudgetUsd: tools.monthlyBudgetUsd,
    webResearch: tools.webResearch,
    imageGeneration: tools.imageGeneration,
    spentThisMonth: Math.round(spent * 100) / 100,
  };
}

export type TeamMember = { id: string; userId: string; name: string; email: string; image: string | null; role: string; joinedAt: string };
export type PendingInvite = { id: string; email: string; role: string; expiresAt: string; invitedBy: string };

export async function getTeam(workspaceId: string): Promise<{ members: TeamMember[]; invites: PendingInvite[] }> {
  const [members, invites] = await Promise.all([
    db
      .select({ id: schema.member.id, userId: schema.user.id, name: schema.user.name, email: schema.user.email, image: schema.user.image, role: schema.member.role, joinedAt: schema.member.createdAt })
      .from(schema.member)
      .innerJoin(schema.user, eq(schema.member.userId, schema.user.id))
      .where(eq(schema.member.organizationId, workspaceId))
      .orderBy(asc(schema.member.createdAt)),
    db
      .select({ id: schema.invitation.id, email: schema.invitation.email, role: schema.invitation.role, expiresAt: schema.invitation.expiresAt, invitedBy: schema.user.name })
      .from(schema.invitation)
      .innerJoin(schema.user, eq(schema.invitation.inviterId, schema.user.id))
      .where(and(eq(schema.invitation.organizationId, workspaceId), eq(schema.invitation.status, "pending"), gt(schema.invitation.expiresAt, new Date())))
      .orderBy(desc(schema.invitation.createdAt)),
  ]);
  return {
    members: members.map((m) => ({ ...m, joinedAt: m.joinedAt.toISOString() })),
    invites: invites.map((i) => ({ ...i, role: i.role ?? "member", expiresAt: i.expiresAt.toISOString() })),
  };
}
