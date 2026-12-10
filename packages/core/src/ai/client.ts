import Anthropic from "@anthropic-ai/sdk";
import { env } from "../env";
import { monthSpend, recordUsage } from "../repos/usage";
import { getTools } from "../settings";

export const MODEL = "claude-opus-5-5";

const PRICE_PER_MTOK = { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 };
const WEB_SEARCH_PER_REQUEST = 0.01;

export class AiUnavailableError extends Error {
  constructor() {
    super("No Claude API key is configured. Add one in Settings → Tools so Riavelon can work.");
  }
}

export class BudgetExceededError extends Error {
  constructor(public readonly limit: number) {
    super(`This month's AI budget of $${limit.toFixed(2)} is used up. Raise it in Settings → Tools to let Riavelon continue.`);
  }
}

export type AiAccess = { client: Anthropic; source: "workspace" | "platform" };

export async function aiFor(workspaceId: string): Promise<AiAccess> {
  const tools = await getTools(workspaceId);
  if (tools.anthropicKey) return { client: new Anthropic({ apiKey: tools.anthropicKey, maxRetries: 3, timeout: 10 * 60_000 }), source: "workspace" };
  const e = env();
  if (e.RIAVELON_PLATFORM_AI && e.ANTHROPIC_API_KEY) return { client: new Anthropic({ apiKey: e.ANTHROPIC_API_KEY, maxRetries: 3, timeout: 10 * 60_000 }), source: "platform" };
  throw new AiUnavailableError();
}

export async function assertBudget(workspaceId: string) {
  const [tools, spent] = await Promise.all([getTools(workspaceId), monthSpend(workspaceId)]);
  if (tools.monthlyBudgetUsd > 0 && spent >= tools.monthlyBudgetUsd) throw new BudgetExceededError(tools.monthlyBudgetUsd);
}

type Usage = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  server_tool_use?: { web_search_requests?: number | null } | null;
};

export function usageCost(usage: Usage) {
  const cacheRead = usage.cache_read_input_tokens ?? 0;
  const cacheWrite = usage.cache_creation_input_tokens ?? 0;
  const searches = usage.server_tool_use?.web_search_requests ?? 0;
  return (
    (usage.input_tokens * PRICE_PER_MTOK.input +
      usage.output_tokens * PRICE_PER_MTOK.output +
      cacheRead * PRICE_PER_MTOK.cacheRead +
      cacheWrite * PRICE_PER_MTOK.cacheWrite) /
      1_000_000 +
    searches * WEB_SEARCH_PER_REQUEST
  );
}

export async function trackUsage(workspaceId: string, purpose: string, model: string, usage: Usage) {
  const costUsd = usageCost(usage);
  await recordUsage(workspaceId, {
    provider: "anthropic",
    model,
    purpose,
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
    units: usage.server_tool_use?.web_search_requests ?? 0,
    costUsd,
  });
  return costUsd;
}

/** Cheap call used by Settings → Tools to confirm a key works. */
export async function verifyAnthropicKey(apiKey: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await new Anthropic({ apiKey, maxRetries: 1, timeout: 20_000 }).models.retrieve(MODEL);
    return { ok: true };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) return { ok: false, error: "The key was rejected by Anthropic." };
    if (error instanceof Anthropic.PermissionDeniedError) return { ok: false, error: "The key has no access to Claude Opus 5.5." };
    if (error instanceof Anthropic.APIError) return { ok: false, error: `Anthropic returned an error (${error.status ?? "network"}).` };
    return { ok: false, error: "Could not reach Anthropic." };
  }
}
