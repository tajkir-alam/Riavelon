import Anthropic from "@anthropic-ai/sdk";
import type { BetaToolUnion } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { and, eq, gte } from "drizzle-orm";
import { db, schema } from "../db";
import type { Assignment } from "../db/schema";
import { logger } from "../logger";
import type { JobMeta } from "../queue";
import { addEvent, failAssignment, getAssignment, startWorking, stopWorking } from "../repos/assignments";
import { notify } from "../repos/inbox";
import { startOfMonth } from "../repos/usage";
import { runAgent } from "./agent";
import { buildBriefing, type RunReason } from "./briefing";
import { aiFor, AiUnavailableError, BudgetExceededError } from "./client";
import { loadWorkplace, systemPrompt, type Workplace } from "./context";
import type { AgentContext, AgentTool } from "./tool";
import { CREATIVE_TOOLS } from "./tools/creative";
import { mediaTools } from "./tools/media";
import { POST_TOOLS } from "./tools/posts";
import { WORK_TOOLS } from "./tools/work";

const NUDGE =
  "You stopped without calling hand_in or ask_owner, so the owner can't see a result. If the work is complete, call hand_in now. If something blocks you, call ask_owner. Otherwise continue working.";

const ITERATIONS: Partial<Record<Assignment["type"], number>> = { campaign: 80, content_plan: 80, research: 50 };

export function assignmentTools(w: Workplace): { tools: AgentTool[]; serverTools: BetaToolUnion[] } {
  return {
    tools: [...WORK_TOOLS, ...POST_TOOLS, ...CREATIVE_TOOLS, ...mediaTools({ stock: Boolean(w.tools.pexelsKey), generation: Boolean(w.tools.imageGeneration && w.tools.openaiKey) })],
    serverTools: w.tools.webResearch ? [{ type: "web_search_20260318", name: "web_search", max_uses: 10 }] : [],
  };
}

export async function runAssignment(input: { workspaceId: string; assignmentId: string; reason: RunReason }, signal: AbortSignal, meta: JobMeta = { attempt: 0, final: true }) {
  const { workspaceId, assignmentId, reason } = input;
  const assignment = await getAssignment(workspaceId, assignmentId);
  if (!assignment || assignment.status === "done" || assignment.status === "cancelled") return;
  if (assignment.status === "review" && reason !== "revision") return;
  if (assignment.status === "waiting" && reason !== "answer" && reason !== "retry") return;

  let access;
  try {
    access = await aiFor(workspaceId);
  } catch (error) {
    if (error instanceof AiUnavailableError) return failAssignment(workspaceId, assignmentId, error.message);
    throw error;
  }

  const workplace = await loadWorkplace(workspaceId);
  const working = await startWorking(workspaceId, assignmentId);
  const ctx: AgentContext = {
    workspaceId,
    assignment: working,
    employee: workplace.employee,
    handbook: workplace.handbook,
    kit: workplace.kit,
    tools: workplace.tools,
    signal,
    stockResults: new Map(),
  };

  try {
    const briefing = await buildBriefing(workspaceId, working, reason, workplace.employee.timezone, workplace.employee.name);
    const { tools, serverTools } = assignmentTools(workplace);
    const result = await runAgent({
      client: access.client,
      ctx,
      purpose: `assignment:${assignment.type}`,
      system: systemPrompt(workplace),
      messages: [{ role: "user", content: briefing }],
      tools,
      serverTools,
      maxIterations: ITERATIONS[assignment.type] ?? 50,
      nudge: NUDGE,
      isCancelled: async () => (await getAssignment(workspaceId, assignmentId))?.status === "cancelled",
    });

    switch (result.outcome) {
      case "cancelled":
        return void (await stopWorking(workspaceId, assignmentId));
      case "handed_in":
      case "asked":
        return;
      case "refused":
        return failAssignment(
          workspaceId,
          assignmentId,
          "The AI model declined part of this assignment under its usage policy. Rephrase the brief (avoid sensitive or risky requests) and retry.",
        );
      case "exhausted":
        return failAssignment(workspaceId, assignmentId, "This took far more steps than expected, so I stopped to avoid wasting budget. Split it into smaller assignments or simplify the brief, then retry.");
      case "ended":
        return failAssignment(workspaceId, assignmentId, "I stopped without handing anything in. Retry, or add more detail to the brief.");
    }
  } catch (error) {
    if (signal.aborted) {
      await stopWorking(workspaceId, assignmentId);
      throw error;
    }
    if (error instanceof BudgetExceededError) {
      await notifyBudget(workspaceId, error.message);
      return failAssignment(workspaceId, assignmentId, error.message);
    }
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      return failAssignment(workspaceId, assignmentId, "Claude rejected the API key. Update it in Settings → Tools, then retry.");
    }
    if (error instanceof Anthropic.BadRequestError) {
      logger.error({ err: error, assignmentId }, "assignment run rejected by the API");
      return failAssignment(workspaceId, assignmentId, "The AI request was rejected. Retry; if it keeps happening, simplify the brief or the reference files.");
    }
    if (meta.final) {
      logger.error({ err: error, assignmentId }, "assignment run failed on the last attempt");
      return failAssignment(workspaceId, assignmentId, "A technical problem stopped the work after several attempts. Retry in a little while.");
    }
    await stopWorking(workspaceId, assignmentId);
    await addEvent(workspaceId, assignmentId, { kind: "log", actor: "system", body: "Interrupted by a temporary problem. Resuming automatically shortly." });
    throw error;
  }
}

async function notifyBudget(workspaceId: string, message: string) {
  const existing = await db.query.inboxItems.findFirst({
    where: and(eq(schema.inboxItems.workspaceId, workspaceId), eq(schema.inboxItems.kind, "budget"), gte(schema.inboxItems.createdAt, startOfMonth())),
  });
  if (!existing) await notify(workspaceId, { kind: "budget", title: "Monthly AI budget reached", body: message, href: "/settings/tools" });
}
