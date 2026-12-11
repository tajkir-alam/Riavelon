import { eq } from "drizzle-orm";
import { db, schema } from "../db";
import { newId } from "../id";
import { logger } from "../logger";
import { recordUsage } from "../repos/usage";
import { assertBudget } from "./client";
import type { Effort, ModelProvider, ToolCall, ToolResult, Turn } from "./provider";
import { ToolError, type AgentContext, type AgentTool } from "./tool";

export type AgentOutcome = "handed_in" | "asked" | "ended" | "refused" | "exhausted" | "cancelled";

export type AgentRunOptions = {
  provider: ModelProvider;
  ctx: AgentContext;
  purpose: string;
  system: string;
  message: string;
  tools: AgentTool[];
  webSearch?: boolean;
  maxIterations?: number;
  maxTokens?: number;
  effort?: Effort;
  /** Nudge text sent once if the model stops without calling a terminal tool. */
  nudge?: string;
  /** Checked before every model call; lets the owner stop the work between steps. */
  isCancelled?: () => Promise<boolean>;
};

export type AgentResult = { outcome: AgentOutcome; text: string; costUsd: number; runId: string };

export async function runAgent(options: AgentRunOptions): Promise<AgentResult> {
  const { provider, ctx, purpose, tools } = options;
  const byName = new Map(tools.map((t) => [t.name, t]));
  const maxIterations = options.maxIterations ?? 40;
  const conversation = provider.start({
    purpose,
    system: options.system,
    firstMessage: options.message,
    tools,
    webSearch: options.webSearch ?? false,
    maxTokens: options.maxTokens ?? 32_000,
    effort: options.effort ?? "high",
  });

  const runId = newId("run");
  await db.insert(schema.agentRuns).values({ id: runId, workspaceId: ctx.workspaceId, assignmentId: ctx.assignment?.id ?? null, purpose });

  let costUsd = 0;
  let iterations = 0;
  let nudged = false;

  const save = (status: "running" | "completed" | "waiting" | "failed" | "blocked", error?: string) =>
    db
      .update(schema.agentRuns)
      .set({ messages: redactTranscript(conversation.transcript()), iterations, costUsd, status, error: error ?? null, finishedAt: status === "running" ? null : new Date() })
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

      const turn: Turn = await conversation.next(ctx.signal);
      await recordUsage(ctx.workspaceId, { ...turn.usage, purpose });
      costUsd += turn.usage.costUsd;

      if (turn.stop === "refusal") {
        await save("blocked", "refusal");
        return { outcome: "refused", text: "", costUsd, runId };
      }
      if (turn.stop === "pause") continue;

      if (!turn.toolCalls.length) {
        if (turn.stop === "max_tokens") {
          conversation.addUserText("Continue.");
          continue;
        }
        if (options.nudge && !nudged) {
          nudged = true;
          conversation.addUserText(options.nudge);
          continue;
        }
        await save("completed");
        return { outcome: "ended", text: turn.text, costUsd, runId };
      }

      if (turn.stop === "max_tokens") {
        await conversation.addToolResults(turn.toolCalls.map(truncatedResult));
        continue;
      }

      const results: ToolResult[] = [];
      for (const call of turn.toolCalls) {
        if (ctx.finished) {
          results.push({ id: call.id, name: call.name, isError: true, content: "Skipped: the assignment was already handed in or paused." });
          continue;
        }
        results.push(await executeTool(byName.get(call.name), call, ctx));
      }
      await conversation.addToolResults(results);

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

async function executeTool(tool: AgentTool | undefined, call: ToolCall, ctx: AgentContext): Promise<ToolResult> {
  const fail = (content: string): ToolResult => ({ id: call.id, name: call.name, isError: true, content });
  if (!tool) return fail(`Unknown tool "${call.name}".`);
  const parsed = tool.schema.safeParse(call.input);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ");
    return fail(`Invalid input (${issues}). Fix the input and call the tool again.`);
  }
  try {
    const output = await tool.run(parsed.data, ctx);
    const content = typeof output === "string" || Array.isArray(output) ? output : JSON.stringify(output);
    return { id: call.id, name: call.name, content };
  } catch (error) {
    if (error instanceof ToolError) return fail(error.message);
    if (ctx.signal.aborted) throw error;
    logger.error({ err: error, tool: call.name }, "agent tool failed");
    return fail("The tool failed unexpectedly. Try a different approach or continue without it.");
  }
}

function truncatedResult(call: ToolCall): ToolResult {
  return { id: call.id, name: call.name, isError: true, content: "Your output was cut off before this tool input was complete. Call the tool again with shorter input." };
}

/** Strips base64 image payloads so transcripts stay small in the database. */
function redactTranscript(messages: unknown[]): unknown[] {
  return JSON.parse(
    JSON.stringify(messages, (key, value) => (key === "data" && typeof value === "string" && value.length > 512 ? "[binary omitted]" : value)),
  ) as unknown[];
}
