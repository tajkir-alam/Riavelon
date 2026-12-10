import { z } from "zod";
import type { Deliverable } from "../../domain";
import { addDeliverables, addEvent, askOwner, getAssignment, handIn, logStep } from "../../repos/assignments";
import { addPreference } from "../../repos/handbook";
import { defineTool, requireAssignment, ToolError } from "../tool";

export const logProgress = defineTool({
  name: "log_progress",
  description:
    "Add a line to the assignment's work log, which the owner watches live. Call it at each meaningful step (planning, drafting, designing, editing, checking). Short, present tense, no more than one sentence.",
  schema: z.object({ step: z.string().min(2).max(200).describe("e.g. 'Designing the poster in square and story formats'") }),
  run: async ({ step }, ctx) => {
    const a = requireAssignment(ctx);
    await logStep(ctx.workspaceId, a.id, step);
    return "Logged.";
  },
});

export const askOwnerTool = defineTool({
  name: "ask_owner",
  description:
    "Ask the owner a question when you are genuinely blocked. This pauses the assignment until they answer (it may take hours), so first do every part of the work you can, then ask once, combining all open questions. Offer options when a quick choice would unblock you. Do not ask for permission to do your job or for things you can reasonably decide.",
  schema: z.object({
    question: z.string().min(5).max(1500),
    options: z.array(z.string().min(1).max(120)).max(5).optional().describe("Suggested answers the owner can pick with one click"),
  }),
  run: async ({ question, options }, ctx) => {
    const a = requireAssignment(ctx);
    await askOwner(ctx.workspaceId, a.id, question, options ?? []);
    ctx.finished = "asked";
    return "Question sent. The assignment is paused until the owner answers.";
  },
});

export const handInTool = defineTool({
  name: "hand_in",
  description:
    "Hand in the finished assignment for review. Call it once, at the very end, after every deliverable has been created and checked. Deliverables created with your tools in this assignment are attached automatically.",
  schema: z.object({
    note: z.string().min(10).max(1500).describe("To the owner: what you made, key decisions and assumptions, what to double-check. Under 120 words."),
  }),
  run: async ({ note }, ctx) => {
    const a = requireAssignment(ctx);
    const current = await getAssignment(ctx.workspaceId, a.id);
    if (!current?.deliverables.length) throw new ToolError("There is nothing to hand in yet. Create the deliverables first (posts, designs, videos or a document).");
    await handIn(ctx.workspaceId, a.id, note, []);
    ctx.finished = "handed_in";
    return "Handed in for review.";
  },
});

export const remember = defineTool({
  name: "remember",
  description:
    "Save a lasting preference learned from the owner's feedback or answers, so future work follows it. Write it as a clear instruction to yourself, e.g. 'Never use exclamation marks in captions'. Only for durable preferences, not one-off details of this assignment.",
  schema: z.object({ preference: z.string().min(5).max(300) }),
  run: async ({ preference }, ctx) => {
    await addPreference(ctx.workspaceId, preference, "riavelon", ctx.assignment?.id);
    return "Saved to learned preferences.";
  },
});

export const writeDocument = defineTool({
  name: "write_document",
  description:
    "Create a written deliverable (content plan, research report, recap, strategy notes) in Markdown. Use headings, short paragraphs, bullet lists and tables where helpful. Cite sources as links when you used web search. It is attached to the assignment as a deliverable.",
  schema: z.object({
    title: z.string().min(3).max(140),
    markdown: z.string().min(50).max(60_000),
  }),
  run: async ({ title, markdown }, ctx) => {
    const a = requireAssignment(ctx);
    const event = await addEvent(ctx.workspaceId, a.id, { kind: "log", actor: "riavelon", body: `Wrote “${title}”`, data: { document: { title, markdown } } });
    const deliverable: Deliverable = { kind: "report", id: event.id, title };
    await addDeliverables(ctx.workspaceId, a.id, [deliverable]);
    return { documentId: event.id, note: "Document attached to the assignment." };
  },
});

export const WORK_TOOLS = [logProgress, askOwnerTool, handInTool, remember, writeDocument];
