import Anthropic from "@anthropic-ai/sdk";
import type {
  BetaContentBlockParam,
  BetaMessage,
  BetaMessageParam,
  BetaTextBlockParam,
  BetaToolResultBlockParam,
  BetaToolUnion,
  BetaToolUseBlock,
} from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { eq } from "drizzle-orm";
import { db, schema } from "../db";
import { newId } from "../id";
import { logger } from "../logger";
import { assertBudget, MODEL, trackUsage } from "./client";
import { toApiTool, ToolError, type AgentContext, type AgentTool } from "./tool";

export type AgentOutcome = "handed_in" | "asked" | "ended" | "refused" | "exhausted" | "cancelled";

export type AgentRunOptions = {
  client: Anthropic;
  ctx: AgentContext;
  purpose: string;
  system: string;
  messages: BetaMessageParam[];
  tools: AgentTool[];
  serverTools?: BetaToolUnion[];
  maxIterations?: number;
  maxTokens?: number;
  effort?: "low" | "medium" | "high";
  /** Nudge text sent once if the model stops without calling a terminal tool. */
  nudge?: string;
  /** Checked before every model call; lets the owner stop the work between steps. */
  isCancelled?: () => Promise<boolean>;
};

export type AgentResult = { outcome: AgentOutcome; text: string; costUsd: number; runId: string };

export class AgentError extends Error {}

const JSON_RETRIES = 2;

export async function runAgent(options: AgentRunOptions): Promise<AgentResult> {
  const { client, ctx, purpose, tools } = options;
  const byName = new Map(tools.map((t) => [t.name, t]));
  const apiTools: BetaToolUnion[] = [...tools.map(toApiTool), ...(options.serverTools ?? [])];
  const system: BetaTextBlockParam[] = [{ type: "text", text: options.system }];
  const messages = [...options.messages];
  const maxIterations = options.maxIterations ?? 40;

  const runId = newId("run");
  await db.insert(schema.agentRuns).values({ id: runId, workspaceId: ctx.workspaceId, assignmentId: ctx.assignment?.id ?? null, purpose });

  let costUsd = 0;
  let iterations = 0;
  let nudged = false;
  let jsonFailures = 0;

  const save = (status: "running" | "completed" | "waiting" | "failed" | "blocked", error?: string) =>
    db
      .update(schema.agentRuns)
      .set({ messages: redactTranscript(messages), iterations, costUsd, status, error: error ?? null, finishedAt: status === "running" ? null : new Date() })
      .where(eq(schema.agentRuns.id, runId));

  try {
    while (iterations < maxIterations) {
      ctx.signal.throwIfAborted();
      if (await options.isCancelled?.()) {
        await save("failed", "cancelled");
        return { outcome: "cancelled", text: "", costUsd, runId };
      }
      await assertBudget(ctx.workspaceId);
      iterations++;

      let message: BetaMessage;
      try {
        const stream = client.beta.messages.stream(
          {
            model: MODEL,
            max_tokens: options.maxTokens ?? 32_000,
            system,
            messages,
            tools: apiTools,
            cache_control: { type: "ephemeral" },
            output_config: { effort: options.effort ?? "high" },
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
          },
          { signal: ctx.signal },
        );
        message = await stream.finalMessage();
        jsonFailures = 0;
      } catch (error) {
        if (error instanceof Anthropic.APIError || ctx.signal.aborted || jsonFailures++ >= JSON_RETRIES) throw error;
        logger.warn({ err: error, runId }, "unparseable tool input or dropped stream, re-issuing the turn");
        continue;
      }

      costUsd += await trackUsage(ctx.workspaceId, purpose, message.model, message.usage);

      if (message.stop_reason === "refusal") {
        await save("blocked", "refusal");
        return { outcome: "refused", text: "", costUsd, runId };
      }

      messages.push({ role: "assistant", content: message.content as BetaContentBlockParam[] });

      if (message.stop_reason === "pause_turn") continue;

      const toolUses = message.content.filter((b): b is BetaToolUseBlock => b.type === "tool_use");

      if (!toolUses.length) {
        if (message.stop_reason === "max_tokens") {
          messages.push({ role: "user", content: "Continue." });
          continue;
        }
        if (options.nudge && !nudged) {
          nudged = true;
          messages.push({ role: "user", content: options.nudge });
          continue;
        }
        await save("completed");
        return { outcome: "ended", text: finalText(message), costUsd, runId };
      }

      if (message.stop_reason === "max_tokens") {
        messages.push({ role: "user", content: toolUses.map((t) => truncatedResult(t.id)) });
        continue;
      }

      const results: BetaToolResultBlockParam[] = [];
      for (const use of toolUses) {
        if (ctx.finished) {
          results.push({ type: "tool_result", tool_use_id: use.id, is_error: true, content: "Skipped: the assignment was already handed in or paused." });
          continue;
        }
        results.push(await executeTool(byName.get(use.name), use, ctx));
      }
      messages.push({ role: "user", content: results });

      if (ctx.finished) {
        await save(ctx.finished === "asked" ? "waiting" : "completed");
        return { outcome: ctx.finished, text: "", costUsd, runId };
      }
      await save("running");
    }
    await save("failed", "iteration limit");
    return { outcome: "exhausted", text: "", costUsd, runId };
  } catch (error) {
    await save("failed", error instanceof Error ? error.message : String(error)).catch(() => {});
    throw error;
  }
}

async function executeTool(tool: AgentTool | undefined, use: BetaToolUseBlock, ctx: AgentContext): Promise<BetaToolResultBlockParam> {
  if (!tool) return { type: "tool_result", tool_use_id: use.id, is_error: true, content: `Unknown tool "${use.name}".` };
  const parsed = tool.schema.safeParse(use.input);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ");
    return { type: "tool_result", tool_use_id: use.id, is_error: true, content: `Invalid input (${issues}). Fix the input and call the tool again.` };
  }
  try {
    const output = await tool.run(parsed.data, ctx);
    const content = typeof output === "string" || Array.isArray(output) ? output : JSON.stringify(output);
    return { type: "tool_result", tool_use_id: use.id, content };
  } catch (error) {
    if (error instanceof ToolError) return { type: "tool_result", tool_use_id: use.id, is_error: true, content: error.message };
    if (ctx.signal.aborted) throw error;
    logger.error({ err: error, tool: use.name }, "agent tool failed");
    return { type: "tool_result", tool_use_id: use.id, is_error: true, content: "The tool failed unexpectedly. Try a different approach or continue without it." };
  }
}

function truncatedResult(id: string): BetaToolResultBlockParam {
  return { type: "tool_result", tool_use_id: id, is_error: true, content: "Your output was cut off before this tool input was complete. Call the tool again with shorter input." };
}

function finalText(message: BetaMessage) {
  return message.content
    .filter((b) => b.type === "text")
    .map((b) => (b as { text: string }).text)
    .join("\n")
    .trim();
}

/** Strips base64 image payloads so transcripts stay small in the database. */
function redactTranscript(messages: BetaMessageParam[]): unknown[] {
  return JSON.parse(
    JSON.stringify(messages, (key, value) => (key === "data" && typeof value === "string" && value.length > 512 ? "[binary omitted]" : value)),
  ) as unknown[];
}
