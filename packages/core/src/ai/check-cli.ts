/**
 * Talks to an AI provider the way an assignment does: every agent tool declared, web search on, one tool call
 * that returns an image, then a text answer. Uses the server keys from .env, writes nothing to the database.
 *   pnpm ai:check gemini
 *   pnpm ai:check claude
 */
import { deflateSync, crc32 } from "node:zlib";
import { z } from "zod";
import { env } from "../env";
import { anthropicProvider, verifyAnthropicKey } from "./anthropic";
import { geminiProvider, verifyGeminiKey } from "./gemini";
import type { ToolBlock, TurnUsage } from "./provider";
import { defineTool, type AgentTool } from "./tool";
import { CREATIVE_TOOLS } from "./tools/creative";
import { mediaTools } from "./tools/media";
import { POST_TOOLS } from "./tools/posts";
import { WORK_TOOLS } from "./tools/work";

const which = (process.argv[2] ?? "gemini").toLowerCase();
if (which !== "gemini" && which !== "claude") {
  console.error("Usage: pnpm ai:check <gemini|claude>");
  process.exit(1);
}
const e = env();
const apiKey = which === "gemini" ? e.GEMINI_API_KEY : e.ANTHROPIC_API_KEY;
if (!apiKey) {
  console.error(`✗ Set ${which === "gemini" ? "GEMINI_API_KEY" : "ANTHROPIC_API_KEY"} in .env first.`);
  process.exit(1);
}

const step = async <T>(label: string, run: () => Promise<T>) => {
  try {
    const result = await run();
    console.log(`✓ ${label}`);
    return result;
  } catch (error) {
    console.error(`✗ ${label}: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
};

const SWATCH: ToolBlock[] = [{ type: "image", mediaType: "image/png", data: solidPng(64, [220, 30, 30]).toString("base64") }];
const swatch = defineTool({
  name: "inspect_swatch",
  description: "Shows the colour swatch for this connection test. Call it once, then name the colour you see.",
  schema: z.object({}),
  run: async () => SWATCH,
});
const tools: AgentTool[] = [...WORK_TOOLS, ...POST_TOOLS, ...CREATIVE_TOOLS, ...mediaTools({ stock: true, generation: true }), swatch];

const provider = which === "gemini" ? geminiProvider(apiKey) : anthropicProvider(apiKey);
console.log(`Provider: ${provider.label} (${provider.model}), ${tools.length} tools declared, web search on`);

await step("key accepted", async () => {
  const check = which === "gemini" ? await verifyGeminiKey(apiKey) : await verifyAnthropicKey(apiKey);
  if (!check.ok) throw new Error(check.error);
});

const usage: TurnUsage[] = [];
const signal = AbortSignal.timeout(180_000);
const conversation = provider.start({
  purpose: "check",
  system: "You are running a short connection test. Follow the user's instructions exactly.",
  firstMessage: "Call inspect_swatch exactly once. After you see it, reply with only the colour name.",
  tools,
  webSearch: true,
  maxTokens: 2000,
  effort: "low",
});

const first = await step("tool call", async () => {
  const turn = await conversation.next(signal);
  usage.push(turn.usage);
  const call = turn.toolCalls.find((c) => c.name === "inspect_swatch");
  if (!call) throw new Error(`expected inspect_swatch, got ${turn.stop}${turn.toolCalls.length ? ` with ${turn.toolCalls.map((c) => c.name).join(", ")}` : `: "${turn.text}"`}`);
  return turn;
});

await step("image in the tool result understood", async () => {
  await conversation.addToolResults(first.toolCalls.map((c) => ({ id: c.id, name: c.name, content: c.name === "inspect_swatch" ? SWATCH : "Not part of this test." })));
  const turn = await conversation.next(signal);
  usage.push(turn.usage);
  if (!/red/i.test(turn.text)) throw new Error(`expected "red", got ${turn.stop}: "${turn.text}"`);
});

const total = usage.reduce((sum, u) => ({ input: sum.input + (u.inputTokens ?? 0), output: sum.output + (u.outputTokens ?? 0), cost: sum.cost + u.costUsd }), { input: 0, output: 0, cost: 0 });
console.log(`${provider.label} works. ${total.input} input + ${total.output} output tokens, about $${total.cost.toFixed(4)} at list price.`);
process.exit(0);

function solidPng(size: number, [r, g, b]: [number, number, number]) {
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 3).map((_, i) => [r, g, b][i % 3]!)]);
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(Array.from({ length: size }, () => row)))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
