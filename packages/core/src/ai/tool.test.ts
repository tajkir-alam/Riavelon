import { describe, expect, it } from "vitest";
import { toClaudeTool } from "./anthropic";
import { inputSchema } from "./tool";
import { CREATIVE_TOOLS } from "./tools/creative";
import { mediaTools } from "./tools/media";
import { POST_TOOLS } from "./tools/posts";
import { WORK_TOOLS } from "./tools/work";

const ALL = [...WORK_TOOLS, ...POST_TOOLS, ...CREATIVE_TOOLS, ...mediaTools({ stock: true, generation: true })];

describe("agent tools", () => {
  it("have unique names", () => {
    expect(new Set(ALL.map((t) => t.name)).size).toBe(ALL.length);
  });

  it.each(ALL.map((t) => [t.name, t] as const))("%s converts to a Claude tool", (_, tool) => {
    const api = toClaudeTool(tool);
    expect(api.input_schema.type).toBe("object");
    expect(api.input_schema).not.toHaveProperty("$schema");
    expect(api.eager_input_streaming).toBe(true);
    expect(api.description?.length ?? 0).toBeGreaterThan(40);
  });

  it.each(ALL.map((t) => [t.name, t] as const))("%s has a plain JSON schema for other providers", (_, tool) => {
    const schema = inputSchema(tool);
    expect(schema.type).toBe("object");
    expect(schema).not.toHaveProperty("$schema");
  });

  it("rejects malformed input before running", () => {
    const createPost = POST_TOOLS.find((t) => t.name === "create_post")!;
    expect(createPost.schema.safeParse({ title: "x" }).success).toBe(false);
    expect(createPost.schema.safeParse({ title: "Launch", caption: "Hello", platforms: ["instagram"], scheduledAt: "2027-01-01T10:00:00+01:00" }).success).toBe(true);
  });
});
