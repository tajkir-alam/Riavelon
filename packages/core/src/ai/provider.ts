import type { UsageInput } from "../repos/usage";
import type { AiProviderId } from "../settings";
import type { AgentTool } from "./tool";

/** What a tool hands back to the model. Providers translate these blocks into their own wire format. */
export type ToolBlock = { type: "text"; text: string } | { type: "image"; mediaType: string; data: string } | { type: "image"; url: string };
export type ToolOutput = string | ToolBlock[];

export type ToolCall = { id: string; name: string; input: unknown };
export type ToolResult = { id: string; name: string; content: ToolOutput; isError?: boolean };

export type TurnStop = "end" | "tool_use" | "max_tokens" | "refusal" | "pause";
export type TurnUsage = Omit<UsageInput, "purpose">;
export type Turn = { stop: TurnStop; text: string; toolCalls: ToolCall[]; usage: TurnUsage };

export type Effort = "low" | "medium" | "high";

export type ConversationOptions = {
  purpose: string;
  system: string;
  firstMessage: string;
  tools: AgentTool[];
  webSearch: boolean;
  maxTokens: number;
  effort: Effort;
};

/** One model conversation. Each provider keeps its own native transcript so signatures and server tool blocks are echoed back untouched. */
export interface Conversation {
  next(signal: AbortSignal): Promise<Turn>;
  addToolResults(results: ToolResult[]): Promise<void>;
  addUserText(text: string): void;
  transcript(): unknown[];
}

export interface ModelProvider {
  id: AiProviderId;
  label: string;
  model: string;
  start(options: ConversationOptions): Conversation;
}

/** The provider rejected the key (revoked, wrong project, no model access). */
export class AiKeyRejectedError extends Error {}

/** Quota used up or the model overloaded. Worth retrying later; the message is shown to the owner if retries run out. */
export class AiBusyError extends Error {}

/** The provider refused the request as malformed or too large; retrying the same request won't help. */
export class AiRequestRejectedError extends Error {}

export const toolText = (content: ToolOutput) =>
  typeof content === "string"
    ? content
    : content
        .filter((b): b is Extract<ToolBlock, { type: "text" }> => b.type === "text")
        .map((b) => b.text)
        .join("\n");
