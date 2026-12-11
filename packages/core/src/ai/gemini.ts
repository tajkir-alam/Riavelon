import {
  ApiError,
  FinishReason,
  FunctionCallingConfigMode,
  GoogleGenAI,
  ThinkingLevel,
  type Content,
  type FunctionDeclaration,
  type FunctionResponsePart,
  type GenerateContentConfig,
  type GenerateContentResponse,
  type Part,
  type Tool,
} from "@google/genai";
import { env } from "../env";
import { logger } from "../logger";
import { AiBusyError, AiKeyRejectedError, AiRequestRejectedError, toolText, type Conversation, type ConversationOptions, type Effort, type ModelProvider, type ToolBlock, type ToolResult, type Turn, type TurnUsage } from "./provider";
import { inputSchema } from "./tool";

type Price = { input: number; output: number; cacheRead: number };

/** USD per million tokens, standard tier (ai.google.dev/pricing). Thinking tokens bill as output. */
const PRICES: Record<string, Price> = {
  "gemini-4-carbon": { input: 4, output: 20, cacheRead: 0.2 },
  "gemini-4-neon": { input: 3, output: 15, cacheRead: 0.15 },
  "gemini-4-hydrogen": { input: 1.5, output: 7.5, cacheRead: 0.075 },
  "gemini-3.8-flash": { input: 0.75, output: 3.75, cacheRead: 0.075 },
  "gemini-3.5-flash-lite": { input: 0.3, output: 2.5, cacheRead: 0.03 },
};
const FLASH_REPRICE = { from: Date.UTC(2027, 0, 1), price: { input: 1.5, output: 7.5, cacheRead: 0.15 } };

const THINKING: Record<Effort, ThinkingLevel> = { low: ThinkingLevel.LOW, medium: ThinkingLevel.MEDIUM, high: ThinkingLevel.HIGH };
const REFUSALS = new Set<FinishReason | undefined>([
  FinishReason.SAFETY,
  FinishReason.PROHIBITED_CONTENT,
  FinishReason.BLOCKLIST,
  FinishReason.SPII,
  FinishReason.RECITATION,
  FinishReason.IMAGE_SAFETY,
  FinishReason.IMAGE_PROHIBITED_CONTENT,
]);
const GLITCHES = new Set<FinishReason | undefined>([FinishReason.MALFORMED_FUNCTION_CALL, FinishReason.UNEXPECTED_TOOL_CALL]);
const GLITCH_RETRIES = 2;
const INLINE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_FETCHED_IMAGE_BYTES = 4_000_000;

export function geminiProvider(apiKey: string, model = env().GEMINI_MODEL): ModelProvider {
  const client = new GoogleGenAI({ apiKey, httpOptions: { timeout: 10 * 60_000, retryOptions: { attempts: 4 } } });
  return { id: "gemini", label: "Gemini", model, start: (options) => new GeminiConversation(client, model, options) };
}

class GeminiConversation implements Conversation {
  private readonly contents: Content[];
  private readonly functions: FunctionDeclaration[];
  private search: boolean;
  private readonly callIds = new Map<string, string | undefined>();
  private calls = 0;

  constructor(
    private readonly client: GoogleGenAI,
    private readonly model: string,
    private readonly o: ConversationOptions,
  ) {
    this.contents = [{ role: "user", parts: [{ text: o.firstMessage }] }];
    this.functions = o.tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: inputSchema(t) }));
    this.search = o.webSearch;
  }

  private config(): GenerateContentConfig {
    const fns = this.functions;
    const tools: Tool[] = [...(fns.length ? [{ functionDeclarations: fns }] : []), ...(this.search ? [{ googleSearch: {} }] : [])];
    return {
      systemInstruction: this.o.system,
      maxOutputTokens: this.o.maxTokens,
      thinkingConfig: { thinkingLevel: THINKING[this.o.effort] },
      ...(tools.length ? { tools } : {}),
      // Mixing Google Search with function calls needs server tool context circulation, which only works in VALIDATED mode.
      ...(fns.length && this.search ? { toolConfig: { includeServerSideToolInvocations: true, functionCallingConfig: { mode: FunctionCallingConfigMode.VALIDATED } } } : {}),
    };
  }

  async next(signal: AbortSignal): Promise<Turn> {
    let usage: TurnUsage | null = null;
    for (let attempt = 0; ; attempt++) {
      const response = await this.request(signal);
      usage = addUsage(usage, this.usageOf(response));
      if (response.promptFeedback?.blockReason) return { stop: "refusal", text: "", toolCalls: [], usage };

      const candidate = response.candidates?.[0];
      const reason = candidate?.finishReason;
      if (REFUSALS.has(reason)) return { stop: "refusal", text: "", toolCalls: [], usage };
      if (GLITCHES.has(reason) && attempt < GLITCH_RETRIES) {
        logger.warn({ reason, purpose: this.o.purpose }, "Gemini returned a malformed tool call, re-issuing the turn");
        continue;
      }

      const parts = candidate?.content?.parts ?? [];
      if (parts.length) this.contents.push({ role: "model", parts });

      const toolCalls = parts
        .filter((p): p is Part & { functionCall: NonNullable<Part["functionCall"]> } => Boolean(p.functionCall?.name))
        .map((p) => {
          const id = `${p.functionCall.name}:${++this.calls}`;
          this.callIds.set(id, p.functionCall.id);
          return { id, name: p.functionCall.name!, input: p.functionCall.args ?? {} };
        });
      const text = parts
        .filter((p) => p.text && !p.thought)
        .map((p) => p.text)
        .join("")
        .trim();
      // Function call parts arrive whole, so calls made before the token limit are still valid.
      const stop = toolCalls.length ? "tool_use" : reason === FinishReason.MAX_TOKENS ? "max_tokens" : "end";
      return { stop, text, toolCalls, usage };
    }
  }

  async addToolResults(results: ToolResult[]) {
    const parts: Part[] = [];
    for (const r of results) {
      const blocks = typeof r.content === "string" ? [] : r.content.filter((b): b is Extract<ToolBlock, { type: "image" }> => b.type === "image");
      const media = (await Promise.all(blocks.map(toInline))).filter((p): p is FunctionResponsePart => Boolean(p));
      const text = toolText(r.content) + (media.length < blocks.length ? "\n(Some images could not be loaded.)" : "");
      parts.push({
        functionResponse: {
          id: this.callIds.get(r.id),
          name: r.name,
          response: r.isError ? { error: text } : { output: text },
          ...(media.length ? { parts: media } : {}),
        },
      });
    }
    this.contents.push({ role: "user", parts });
  }

  addUserText(text: string) {
    this.contents.push({ role: "user", parts: [{ text }] });
  }

  transcript() {
    return this.contents;
  }

  private async request(signal: AbortSignal): Promise<GenerateContentResponse> {
    try {
      return await this.client.models.generateContent({ model: this.model, contents: this.contents, config: { ...this.config(), abortSignal: signal } });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      // Free keys have no Google Search quota. Carry on without web research unless searches already happened in this conversation.
      if (error.status === 429 && this.search && !this.contents.some((c) => c.parts?.some((p) => p.toolCall))) {
        logger.warn({ purpose: this.o.purpose }, "Gemini refused Google Search for quota, continuing without web research");
        this.search = false;
        return this.request(signal);
      }
      throw translate(error, this.model);
    }
  }

  private usageOf(response: GenerateContentResponse): TurnUsage {
    const u = response.usageMetadata ?? {};
    const cached = u.cachedContentTokenCount ?? 0;
    const input = (u.promptTokenCount ?? 0) + (u.toolUsePromptTokenCount ?? 0) - cached;
    const output = (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0);
    const price = priceOf(this.model);
    const costUsd = price ? (input * price.input + output * price.output + cached * price.cacheRead) / 1_000_000 : 0;
    return { provider: "gemini", model: response.modelVersion ?? this.model, inputTokens: input, outputTokens: output, cacheReadTokens: cached, costUsd };
  }
}

function addUsage(sum: TurnUsage | null, next: TurnUsage): TurnUsage {
  if (!sum) return next;
  return {
    ...next,
    inputTokens: (sum.inputTokens ?? 0) + (next.inputTokens ?? 0),
    outputTokens: (sum.outputTokens ?? 0) + (next.outputTokens ?? 0),
    cacheReadTokens: (sum.cacheReadTokens ?? 0) + (next.cacheReadTokens ?? 0),
    costUsd: sum.costUsd + next.costUsd,
  };
}

function priceOf(model: string): Price | null {
  const key = Object.keys(PRICES)
    .filter((k) => model.startsWith(k))
    .sort((a, b) => b.length - a.length)[0];
  if (!key) return null;
  if (key === "gemini-3.8-flash" && Date.now() >= FLASH_REPRICE.from) return FLASH_REPRICE.price;
  return PRICES[key]!;
}

async function toInline(block: Extract<ToolBlock, { type: "image" }>): Promise<FunctionResponsePart | null> {
  if (!("url" in block)) return INLINE_MIMES.has(block.mediaType) ? { inlineData: { mimeType: block.mediaType, data: block.data } } : null;
  try {
    const res = await fetch(block.url, { signal: AbortSignal.timeout(15_000) });
    const mimeType = res.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
    if (!res.ok || !INLINE_MIMES.has(mimeType)) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > MAX_FETCHED_IMAGE_BYTES) return null;
    return { inlineData: { mimeType, data: bytes.toString("base64") } };
  } catch {
    return null;
  }
}

const keyProblem = (error: ApiError) => error.status === 401 || error.status === 403 || (error.status === 400 && /api[ _]?key/i.test(error.message));

function translate(error: ApiError, model: string) {
  if (keyProblem(error)) return new AiKeyRejectedError("Gemini rejected the API key. Update it in Settings → Tools, then retry.");
  if (error.status === 429) {
    return new AiBusyError("Gemini says this key's quota is used up for now (free keys have small per-minute and daily limits; daily ones reset at midnight Pacific time). Retry later, or switch to Claude in Settings → Tools.");
  }
  if (error.status === 503 || error.status === 504) return new AiBusyError(`Gemini (${model}) is overloaded right now. Retry in a little while, or pick another model or switch to Claude in Settings → Tools.`);
  if (error.status === 400) return new AiRequestRejectedError(error.message);
  return error;
}

/** Cheap call used by Settings → Tools to confirm a key works and can use the configured model. */
export async function verifyGeminiKey(apiKey: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const model = env().GEMINI_MODEL;
  try {
    await new GoogleGenAI({ apiKey, httpOptions: { timeout: 20_000, retryOptions: { attempts: 1 } } }).models.get({ model });
    return { ok: true };
  } catch (error) {
    if (error instanceof ApiError) {
      if (keyProblem(error)) return { ok: false, error: "The key was rejected by Google." };
      if (error.status === 404) return { ok: false, error: `The key has no access to ${model}.` };
      return { ok: false, error: `Google returned an error (${error.status}).` };
    }
    return { ok: false, error: "Could not reach Google." };
  }
}
