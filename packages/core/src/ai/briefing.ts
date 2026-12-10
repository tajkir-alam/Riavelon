import type { Assignment, AssignmentEvent } from "../db/schema";
import { PLATFORMS } from "../domain";
import { getAssets } from "../repos/assets";
import { listEvents } from "../repos/assignments";
import { getDesigns } from "../repos/designs";
import { getPosts } from "../repos/posts";
import { getResponsibility } from "../repos/responsibilities";
import { getVideos } from "../repos/videos";
import { describeBrief, getWorkType } from "../work-types";
import { nowLine } from "./context";

export type RunReason = "start" | "answer" | "revision" | "retry";

const NEXT_STEP: Record<RunReason, string> = {
  start: "Do the assignment: plan, log progress, create every deliverable, check your work, then hand in.",
  answer: "The owner answered your question (latest entries in the history). Continue from where you stopped. Don't redo finished work.",
  revision:
    "The owner requested changes (latest entries in the history). Revise the existing deliverables (update_post and the other update tools) or replace them if needed, then hand in again with a note on what changed. If the feedback reveals a lasting preference, save it with remember.",
  retry: "A previous attempt was interrupted. Review the current deliverables, finish whatever is missing, then hand in.",
};

const fmt = (date: Date, tz: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(date);

const clip = (text: string, max = 600) => (text.length > max ? `${text.slice(0, max)}…` : text);

function historyLine(e: AssignmentEvent, tz: string, employeeName: string): string | null {
  const when = fmt(e.createdAt, tz);
  switch (e.kind) {
    case "question":
      return `[${when}] You asked: ${e.body}`;
    case "answer":
      return `[${when}] Owner answered: ${e.body}`;
    case "comment":
      return `[${when}] Owner commented: ${e.body}`;
    case "hand_in":
      return `[${when}] You handed in: ${e.body}`;
    case "changes_requested":
      return `[${when}] Owner requested changes: ${e.body}`;
    case "approved":
      return `[${when}] Approved${e.body ? `: ${e.body}` : ""}`;
    case "error":
      return `[${when}] Problem: ${e.body}`;
    case "log":
      return e.actor === "riavelon" ? `[${when}] ${employeeName} log: ${e.body}` : null;
    default:
      return null;
  }
}

export async function buildBriefing(workspaceId: string, assignment: Assignment, reason: RunReason, tz: string, employeeName: string): Promise<string> {
  const work = getWorkType(assignment.type);
  const brief = assignment.brief;
  const [events, references, responsibility] = await Promise.all([
    listEvents(workspaceId, assignment.id),
    getAssets(workspaceId, brief.referenceAssetIds),
    assignment.responsibilityId ? getResponsibility(workspaceId, assignment.responsibilityId) : Promise.resolve(undefined),
  ]);

  const sections: string[] = [nowLine(tz)];

  sections.push(
    [
      `# Assignment #${assignment.number}: ${assignment.title}`,
      `Type: ${work.label} · Priority: ${assignment.priority}${assignment.dueAt ? ` · Due: ${fmt(assignment.dueAt, tz)}` : ""}`,
      responsibility ? `Part of your recurring responsibility “${responsibility.name}”.` : "Assigned by the owner.",
      assignment.revisions ? `Revision round: ${assignment.revisions}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  );

  const briefLines = describeBrief(assignment.type, brief).map((row) => `- ${row.label}: ${row.value}`);
  if (brief.platforms.length) briefLines.push(`- Platforms: ${brief.platforms.map((p) => PLATFORMS[p]?.label ?? p).join(", ")}`);
  sections.push(`## Brief\n${briefLines.join("\n") || "- (no structured fields)"}${brief.instructions ? `\n\nInstructions from the owner:\n"""\n${brief.instructions}\n"""` : ""}`);

  if (references.length) {
    sections.push(
      `## Reference assets from the owner\n${references.map((a) => `- ${a.id} · ${a.kind} · “${a.name}”${a.width ? ` · ${a.width}×${a.height}` : ""}`).join("\n")}\nLook at the images with view_image. Use them when they fit.`,
    );
  }

  const history = events.map((e) => historyLine(e, tz, employeeName)).filter((l): l is string => Boolean(l));
  if (history.length) sections.push(`## History\n${history.slice(-40).join("\n")}`);

  const deliverables = await describeDeliverables(workspaceId, assignment, events);
  if (deliverables.length) sections.push(`## Current deliverables\n${deliverables.join("\n")}`);

  sections.push(`## Now\n${NEXT_STEP[reason]}`);
  return sections.join("\n\n");
}

async function describeDeliverables(workspaceId: string, assignment: Assignment, events: AssignmentEvent[]) {
  const ids = (kind: string) => assignment.deliverables.filter((d) => d.kind === kind).map((d) => d.id);
  const [posts, designs, videos] = await Promise.all([getPosts(workspaceId, ids("post")), getDesigns(workspaceId, ids("design")), getVideos(workspaceId, ids("video"))]);
  const lines: string[] = [];
  for (const p of posts) {
    lines.push(
      `- Post ${p.id} “${p.title}” [${p.status}] on ${p.platforms.join(", ")}${p.scheduledAt ? `, scheduled ${p.scheduledAt.toISOString()}` : ", unscheduled"}${p.designId ? `, design ${p.designId}` : ""}${p.videoId ? `, video ${p.videoId}` : ""}${p.mediaAssetIds.length ? `, media ${p.mediaAssetIds.join(", ")}` : ""}\n  Caption: ${clip(p.caption, 400)}${p.reviewNote ? `\n  Owner's note on this post: ${p.reviewNote}` : ""}`,
    );
  }
  for (const d of designs) {
    const source = d.document.source;
    lines.push(`- Design ${d.id} “${d.name}” (${d.preset})${source ? ` from template ${source.templateId} with ${JSON.stringify(source.slots)}` : ", edited by hand"}`);
  }
  for (const v of videos) {
    lines.push(`- Video ${v.id} “${v.name}” render ${v.renderStatus}${storyboardOf(v.project) ? ` · storyboard ${clip(JSON.stringify(storyboardOf(v.project)), 900)}` : ""}`);
  }
  for (const d of assignment.deliverables.filter((x) => x.kind === "report")) {
    const doc = events.find((e) => e.id === d.id)?.data?.document as { title: string; markdown: string } | undefined;
    if (doc) lines.push(`- Document ${d.id} “${doc.title}”:\n${clip(doc.markdown, 3000)}`);
  }
  return lines;
}

const storyboardOf = (project: object) => (project as { source?: unknown }).source;
