import { env } from "../env";
import { AI_PROVIDERS, type AiProviderId, type ToolSettings } from "../settings";

export const CLAUDE_MODEL = "claude-opus-5-5";

export type AiKey = { provider: AiProviderId; apiKey: string; source: "workspace" | "platform" };

export const PROVIDER_LABELS: Record<AiProviderId, string> = { anthropic: "Claude", gemini: "Gemini" };

/** Keys the platform shares with every workspace when RIAVELON_PLATFORM_AI is on. */
export function platformKeys(): Partial<Record<AiProviderId, string>> {
  const e = env();
  if (!e.RIAVELON_PLATFORM_AI) return {};
  return { anthropic: e.ANTHROPIC_API_KEY || undefined, gemini: e.GEMINI_API_KEY || undefined };
}

export function availableProviders(tools: ToolSettings): AiProviderId[] {
  const shared = platformKeys();
  return AI_PROVIDERS.filter((id) => Boolean(ownKey(tools, id) ?? shared[id]));
}

/** The selected provider wins when it has a key; otherwise the other one, so work never stops just because a key was removed. Own keys beat platform keys. */
export function resolveAiKey(tools: ToolSettings): AiKey | null {
  const preferred = tools.aiProvider ?? "anthropic";
  const order = [preferred, ...AI_PROVIDERS.filter((id) => id !== preferred)];
  const shared = platformKeys();
  for (const provider of order) {
    const own = ownKey(tools, provider);
    if (own) return { provider, apiKey: own, source: "workspace" };
    const platform = shared[provider];
    if (platform) return { provider, apiKey: platform, source: "platform" };
  }
  return null;
}

const ownKey = (tools: ToolSettings, id: AiProviderId) => (id === "anthropic" ? tools.anthropicKey : tools.geminiKey) || undefined;
