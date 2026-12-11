import { monthSpend } from "../repos/usage";
import { getTools } from "../settings";
import { anthropicProvider } from "./anthropic";
import { geminiProvider } from "./gemini";
import { resolveAiKey, type AiKey } from "./keys";
import type { ModelProvider } from "./provider";

export class AiUnavailableError extends Error {
  constructor() {
    super("No AI key is configured. Add a Claude or Gemini key in Settings → Tools so Riavelon can work.");
  }
}

export class BudgetExceededError extends Error {
  constructor(public readonly limit: number) {
    super(`This month's AI budget of $${limit.toFixed(2)} is used up. Raise it in Settings → Tools to let Riavelon continue.`);
  }
}

export type AiAccess = { provider: ModelProvider; source: AiKey["source"] };

export async function aiFor(workspaceId: string): Promise<AiAccess> {
  const key = resolveAiKey(await getTools(workspaceId));
  if (!key) throw new AiUnavailableError();
  return { provider: key.provider === "gemini" ? geminiProvider(key.apiKey) : anthropicProvider(key.apiKey), source: key.source };
}

export async function assertBudget(workspaceId: string) {
  const [tools, spent] = await Promise.all([getTools(workspaceId), monthSpend(workspaceId)]);
  if (tools.monthlyBudgetUsd > 0 && spent >= tools.monthlyBudgetUsd) throw new BudgetExceededError(tools.monthlyBudgetUsd);
}
