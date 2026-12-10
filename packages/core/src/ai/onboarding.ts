import { z } from "zod";
import { ASSIGNMENT_TYPES } from "../db/schema";
import { logger } from "../logger";
import { updateHandbook } from "../repos/handbook";
import { setSetting, type StarterAssignment } from "../settings";
import { runAgent } from "./agent";
import { aiFor } from "./client";
import { loadWorkplace, nowLine, systemPrompt } from "./context";
import { defineTool } from "./tool";

const NotesSchema = z.object({
  summary: z.string().min(40).max(2500).describe("Your working notes on the business, in your own words: positioning, audience, voice, what will work on social, open questions."),
  starters: z
    .array(
      z.object({
        title: z.string().min(5).max(100),
        type: z.enum(ASSIGNMENT_TYPES),
        why: z.string().min(10).max(240).describe("One sentence for the owner: why start with this"),
        instructions: z.string().min(20).max(1200).describe("The brief you would want to receive for this assignment"),
      }),
    )
    .min(2)
    .max(4),
});

/** Riavelon reads the handbook after onboarding, writes its notes and proposes first assignments. Returns false when AI is unavailable. */
export async function reviewHandbook(workspaceId: string, signal: AbortSignal = AbortSignal.timeout(180_000)): Promise<boolean> {
  let saved: z.infer<typeof NotesSchema> | null = null;
  const saveNotes = defineTool({
    name: "save_onboarding_notes",
    description: "Save your onboarding notes and the first assignments you propose. Call exactly once.",
    schema: NotesSchema,
    run: async (input) => {
      saved = input;
      return "Saved.";
    },
  });

  try {
    const { client } = await aiFor(workspaceId);
    const w = await loadWorkplace(workspaceId);
    await runAgent({
      client,
      ctx: { workspaceId, assignment: null, employee: w.employee, handbook: { ...w.handbook, summary: "" }, kit: w.kit, tools: w.tools, signal, stockResults: new Map() },
      purpose: "onboarding",
      system: systemPrompt({ ...w, handbook: { ...w.handbook, summary: "" } }),
      messages: [
        {
          role: "user",
          content: `${nowLine(w.employee.timezone)}\n\nIt's your first day. The owner just filled in the handbook above. Read it carefully, then call save_onboarding_notes with (1) your working notes on the business and (2) two to four first assignments you propose, the ones that would create the most value in week one given the goals, platforms and posting target. Be concrete and specific to this business, not generic.`,
        },
      ],
      tools: [saveNotes],
      maxIterations: 3,
      maxTokens: 8000,
      effort: "medium",
    });
  } catch (error) {
    logger.warn({ err: error, workspaceId }, "handbook review skipped");
    return false;
  }

  const notes = saved as z.infer<typeof NotesSchema> | null;
  if (!notes) return false;
  await updateHandbook(workspaceId, { summary: notes.summary });
  await setSetting(workspaceId, "onboarding", { starters: notes.starters as StarterAssignment[] });
  return true;
}
