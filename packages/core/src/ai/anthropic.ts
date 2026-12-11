import Anthropic from "@anthropic-ai/sdk";
import type {
  BetaContentBlockParam,
  BetaMessage,
  BetaMessageParam,
  BetaTool,
  BetaToolResultBlockParam,
  BetaToolUnion,
  BetaToolUseBlock,
} from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { logger } from "../logger";
import { AiKeyRejectedError, AiRequestRejectedError, type Conversation, type ConversationOptions, type ModelProvider, type ToolOutput, type ToolResult, type Turn, type TurnUsage } from "./provider";
import { inputSchema, type AgentTool } from "./tool";

import { CLAUDE_MODEL } from "./keys";

const PRICE_PER_MTOK = { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 };
const WEB_SEARCH_PER_REQUEST = 0.01;
const JSON_RETRIES = 2;

export function anthropicProvider(apiKey: string): ModelProvider {
  const client = new Anthropic({ apiKey, maxRetries: 3, timeout: 10 * 60_000 });
  return { id: "anthropic", label: "Claude", model: CLAUDE_MODEL, start: (options) => new ClaudeConversation(client, options) };
}

class ClaudeConversation implements Conversation {
  private readonly messages: BetaMessageParam[];
  private readonly tools: BetaToolUnion[];

  constructor(
    private readonly client: Anthropic,
    private readonly o: ConversationOptions,
  ) {
    this.messages = [{ role: "user", content: o.firstMessage }];
    this.tools = [...o.tools.map(toClaudeTool), ...(o.webSearch ? [{ type: "web_search_20260318" as const, name: "web_search" as const, max_uses: 10 }] : [])];
  }

  async next(signal: AbortSignal): Promise<Turn> {
    const message = await this.request(signal);
    const usage = usageOf(message);
    if (message.stop_reason === "refusal") return { stop: "refusal", text: "", toolCalls: [], usage };

    this.messages.push({ role: "assistant", content: message.content as BetaContentBlockParam[] });
    if (message.stop_reason === "pause_turn") return { stop: "pause", text: "", toolCalls: [], usage };

    const toolCalls = message.content.filter((b): b is BetaToolUseBlock => b.type === "tool_use").map((b) => ({ id: b.id, name: b.name, input: b.input }));
    const text = message.content
      .filter((b) => b.type === "text")
      .map((b) => (b as { text: string }).text)
      .join("\n")
      .trim();
    const stop = message.stop_reason === "max_tokens" ? "max_tokens" : toolCalls.length ? "tool_use" : "end";
    return { stop, text, toolCalls, usage };
  }

  async addToolResults(results: ToolResult[]) {
    this.messages.push({ role: "user", content: results.map(toClaudeResult) });
  }

  addUserText(text: string) {
    this.messages.push({ role: "user", content: text });
  }

  transcript() {
    return this.messages;
  }

  /** A dropped stream or unparseable streamed tool input is re-issued; API errors are not. */
  private async request(signal: AbortSignal): Promise<BetaMessage> {
    for (let attempt = 0; ; attempt++) {
      try {
        const stream = this.client.beta.messages.stream(
          {
            model: CLAUDE_MODEL,
            max_tokens: this.o.maxTokens,
            system: [{ type: "text", text: this.o.system }],
            messages: this.messages,
            tools: this.tools,
            cache_control: { type: "ephemeral" },
            output_config: { effort: this.o.effort },
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
          },
          { signal },
        );
        return await stream.finalMessage();
      } catch (error) {
        if (error instanceof Anthropic.APIError) throw translate(error);
        if (signal.aborted || attempt >= JSON_RETRIES) throw error;
        logger.warn({ err: error, purpose: this.o.purpose }, "unparseable tool input or dropped stream, re-issuing the turn");
      }
    }
  }
}

function translate(error: InstanceType<typeof Anthropic.APIError>) {
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new AiKeyRejectedError("Claude rejected the API key. Update it in Settings → Tools, then retry.");
  }
  if (error instanceof Anthropic.BadRequestError) return new AiRequestRejectedError(error.message);
  return error;
}

export function toClaudeTool(tool: AgentTool): BetaTool {
  return { name: tool.name, description: tool.description, input_schema: inputSchema(tool), eager_input_streaming: true };
}

function toClaudeResult(result: ToolResult): BetaToolResultBlockParam {
  return { type: "tool_result", tool_use_id: result.id, content: toClaudeContent(result.content), ...(result.isError ? { is_error: true } : {}) };
}

function toClaudeContent(content: ToolOutput): NonNullable<BetaToolResultBlockParam["content"]> {
  if (typeof content === "string") return content;
  return content.map((b) => {
    if (b.type === "text") return b;
    if ("url" in b) return { type: "image", source: { type: "url", url: b.url } };
    return { type: "image", source: { type: "base64", media_type: b.mediaType as "image/jpeg", data: b.data } };
  });
}

function usageOf(message: BetaMessage): TurnUsage {
  const u = message.usage;
  const cacheRead = u.cache_read_input_tokens ?? 0;
  const cacheWrite = u.cache_creation_input_tokens ?? 0;
  const searches = u.server_tool_use?.web_search_requests ?? 0;
  const costUsd =
    (u.input_tokens * PRICE_PER_MTOK.input + u.output_tokens * PRICE_PER_MTOK.output + cacheRead * PRICE_PER_MTOK.cacheRead + cacheWrite * PRICE_PER_MTOK.cacheWrite) / 1_000_000 +
    searches * WEB_SEARCH_PER_REQUEST;
  return {
    provider: "anthropic",
    model: message.model,
    inputTokens: u.input_tokens,
    outputTokens: u.output_tokens,
    cacheReadTokens: cacheRead,
    cacheWriteTokens: cacheWrite,
    units: searches,
    costUsd,
  };
}

/** Cheap call used by Settings → Tools to confirm a key works. */
export async function verifyAnthropicKey(apiKey: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await new Anthropic({ apiKey, maxRetries: 1, timeout: 20_000 }).models.retrieve(CLAUDE_MODEL);
    return { ok: true };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) return { ok: false, error: "The key was rejected by Anthropic." };
    if (error instanceof Anthropic.PermissionDeniedError) return { ok: false, error: "The key has no access to Claude Opus 5.5." };
    if (error instanceof Anthropic.APIError) return { ok: false, error: `Anthropic returned an error (${error.status ?? "network"}).` };
    return { ok: false, error: "Could not reach Anthropic." };
  }
}
