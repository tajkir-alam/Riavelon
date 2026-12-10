import type { BetaTool, BetaToolResultBlockParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { z } from "zod";
import type { Assignment, Handbook } from "../db/schema";
import type { BrandKit, EmployeeProfile } from "../domain";
import type { StockItem } from "../integrations/pexels";
import type { ToolSettings } from "../settings";

export type ToolResultContent = NonNullable<BetaToolResultBlockParam["content"]>;

export type AgentContext = {
  workspaceId: string;
  assignment: Assignment | null;
  employee: EmployeeProfile;
  handbook: Handbook;
  kit: BrandKit;
  tools: ToolSettings;
  signal: AbortSignal;
  stockResults: Map<string, StockItem>;
  /** Set by a terminal tool (hand_in, ask_owner) to end the run. */
  finished?: "handed_in" | "asked";
};

export type AgentTool<S extends z.ZodType = z.ZodType> = {
  name: string;
  description: string;
  schema: S;
  run: (input: z.infer<S>, ctx: AgentContext) => Promise<ToolResultContent | Record<string, unknown>>;
};

/** An error the model should see and recover from (bad id, missing key…). */
export class ToolError extends Error {}

export function defineTool<S extends z.ZodType>(tool: AgentTool<S>): AgentTool {
  return tool as unknown as AgentTool;
}

export function toApiTool(tool: AgentTool): BetaTool {
  const { $schema, ...schema } = z.toJSONSchema(tool.schema, { target: "draft-7", io: "input" }) as Record<string, unknown>;
  void $schema;
  return {
    name: tool.name,
    description: tool.description,
    input_schema: schema as BetaTool["input_schema"],
    eager_input_streaming: true,
  };
}

export function requireAssignment(ctx: AgentContext): Assignment {
  if (!ctx.assignment) throw new ToolError("This tool is only available while working on an assignment.");
  return ctx.assignment;
}
