import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { db, schema } from "../db";
import { emailLayout, sendEmail } from "../email";
import { env } from "../env";
import { logger } from "../logger";
import { notify } from "../repos/inbox";
import { spendSince } from "../repos/usage";
import { runAgent } from "./agent";
import { aiFor, AiUnavailableError, BudgetExceededError } from "./client";
import { loadWorkplace, nowLine, type Workplace } from "./context";

export type ReportPeriod = "daily" | "weekly";

type Facts = {
  period: ReportPeriod;
  handedIn: { number: number; title: string }[];
  approved: { number: number; title: string }[];
  published: { title: string; platforms: string[] }[];
  failedPosts: { title: string }[];
  waitingOnOwner: { number: number; title: string }[];
  awaitingReview: { number: number; title: string }[];
  inProgress: { number: number; title: string; step: string | null }[];
  upcoming: { title: string; at: string }[];
  spendUsd: number;
};

async function gatherFacts(workspaceId: string, period: ReportPeriod, w: Workplace): Promise<Facts> {
  const since = new Date(Date.now() - (period === "daily" ? 24 : 7 * 24) * 3_600_000);
  const until = new Date(Date.now() + (period === "daily" ? 24 : 7 * 24) * 3_600_000);
  const a = schema.assignments;
  const p = schema.posts;
  const [handedIn, approved, published, failedPosts, open, upcoming, spendUsd] = await Promise.all([
    db.query.assignments.findMany({ where: and(eq(a.workspaceId, workspaceId), gte(a.handedInAt, since)), orderBy: desc(a.handedInAt), limit: 30 }),
    db.query.assignments.findMany({ where: and(eq(a.workspaceId, workspaceId), eq(a.status, "done"), gte(a.completedAt, since)), limit: 30 }),
    db.query.posts.findMany({ where: and(eq(p.workspaceId, workspaceId), eq(p.status, "published"), gte(p.publishedAt, since)), limit: 50 }),
    db.query.posts.findMany({ where: and(eq(p.workspaceId, workspaceId), eq(p.status, "failed"), gte(p.updatedAt, since)), limit: 20 }),
    db.query.assignments.findMany({ where: and(eq(a.workspaceId, workspaceId), inArray(a.status, ["todo", "in_progress", "waiting", "review"])), limit: 60 }),
    db.query.posts.findMany({ where: and(eq(p.workspaceId, workspaceId), eq(p.status, "approved"), gte(p.scheduledAt, new Date())), orderBy: p.scheduledAt, limit: 20 }),
    spendSince(workspaceId, since),
  ]);
  const tz = w.employee.timezone;
  const when = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(d);
  return {
    period,
    handedIn: handedIn.map((x) => ({ number: x.number, title: x.title })),
    approved: approved.map((x) => ({ number: x.number, title: x.title })),
    published: published.map((x) => ({ title: x.title, platforms: x.platforms })),
    failedPosts: failedPosts.map((x) => ({ title: x.title })),
    waitingOnOwner: open.filter((x) => x.status === "waiting").map((x) => ({ number: x.number, title: x.title })),
    awaitingReview: open.filter((x) => x.status === "review").map((x) => ({ number: x.number, title: x.title })),
    inProgress: open.filter((x) => x.status === "in_progress" || x.status === "todo").map((x) => ({ number: x.number, title: x.title, step: x.currentStep })),
    upcoming: upcoming.filter((x) => x.scheduledAt && x.scheduledAt <= until).map((x) => ({ title: x.title, at: when(x.scheduledAt!) })),
    spendUsd: Math.round(spendUsd * 100) / 100,
  };
}

function plainReport(f: Facts): string {
  const section = (title: string, items: string[]) => (items.length ? `### ${title}\n${items.map((i) => `- ${i}`).join("\n")}` : "");
  return [
    section("Handed in", f.handedIn.map((x) => `#${x.number} ${x.title}`)),
    section("Approved", f.approved.map((x) => `#${x.number} ${x.title}`)),
    section("Published", f.published.map((x) => `${x.title} (${x.platforms.join(", ")})`)),
    section("Needs your attention", [
      ...f.awaitingReview.map((x) => `Review #${x.number} ${x.title}`),
      ...f.waitingOnOwner.map((x) => `Answer my question on #${x.number} ${x.title}`),
      ...f.failedPosts.map((x) => `Publishing failed: ${x.title}`),
    ]),
    section("In progress", f.inProgress.map((x) => `#${x.number} ${x.title}${x.step ? `: ${x.step}` : ""}`)),
    section("Coming up", f.upcoming.map((x) => `${x.at}: ${x.title}`)),
    `AI and tool spend this ${f.period === "daily" ? "day" : "week"}: $${f.spendUsd.toFixed(2)}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

async function writtenReport(workspaceId: string, w: Workplace, facts: Facts, signal: AbortSignal): Promise<string | null> {
  try {
    const { client } = await aiFor(workspaceId);
    const result = await runAgent({
      client,
      ctx: { workspaceId, assignment: null, employee: w.employee, handbook: w.handbook, kit: w.kit, tools: w.tools, signal, stockResults: new Map() },
      purpose: `report:${facts.period}`,
      system: `You are ${w.employee.name}, ${w.employee.role} at ${w.handbook.businessName || "the business"}. You write your ${facts.period === "daily" ? "end-of-day" : "end-of-week"} report to your manager, the way a reliable junior employee would: short, specific, honest, no filler and no greeting fluff. Write in ${w.handbook.language || "English"}.`,
      messages: [
        {
          role: "user",
          content: `${nowLine(w.employee.timezone)}\n\nFacts for this ${facts.period === "daily" ? "day" : "week"} (JSON):\n${JSON.stringify(facts)}\n\nWrite the report in Markdown: one opening sentence with the headline, then short sections only where there is something to say: "Done", "Needs your attention" (most important first, phrased as clear asks), "In progress", "Coming up"${facts.period === "weekly" ? ', and "Next week I suggest" with 2–3 concrete content ideas based on the handbook goals and what was published' : ""}. Mention the spend in one line at the end. Under ${facts.period === "daily" ? 160 : 260} words. If nothing happened, say so in one or two sentences and suggest what to assign.`,
        },
      ],
      tools: [],
      maxIterations: 2,
      maxTokens: 4000,
      effort: "medium",
    });
    return result.outcome === "ended" && result.text ? result.text : null;
  } catch (error) {
    if (error instanceof AiUnavailableError || error instanceof BudgetExceededError) return null;
    if (signal.aborted) throw error;
    logger.warn({ err: error, workspaceId }, "report writing failed, sending the plain report");
    return null;
  }
}

export async function generateReport(workspaceId: string, period: ReportPeriod, signal: AbortSignal) {
  const w = await loadWorkplace(workspaceId);
  const facts = await gatherFacts(workspaceId, period, w);
  const body = (await writtenReport(workspaceId, w, facts, signal)) ?? plainReport(facts);
  const title = period === "daily" ? `${w.employee.name}'s end-of-day report` : `${w.employee.name}'s weekly report`;
  await notify(workspaceId, { kind: "report", title, body, href: "/inbox" });
  await emailManagers(workspaceId, title, body);
}

async function emailManagers(workspaceId: string, title: string, markdown: string) {
  const managers = await db
    .select({ email: schema.user.email })
    .from(schema.member)
    .innerJoin(schema.user, eq(schema.member.userId, schema.user.id))
    .where(and(eq(schema.member.organizationId, workspaceId), inArray(schema.member.role, ["owner", "admin"])));
  const paragraphs = markdown.split(/\n{2,}/).map((p) => p.replace(/^#+\s*/gm, "").replace(/\*\*/g, ""));
  const html = emailLayout(title, paragraphs, { label: "Open Riavelon", url: `${env().APP_URL}/inbox` });
  await Promise.allSettled(managers.map((m) => sendEmail({ to: m.email, subject: title, text: markdown, html })));
}
