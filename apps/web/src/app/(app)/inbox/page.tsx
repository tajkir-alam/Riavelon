import type { Metadata } from "next";
import Link from "next/link";
import { format, formatDistanceToNowStrict } from "date-fns";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AlertTriangle, ArrowUpRight, CircleDollarSign, FileBarChart, HelpCircle, Inbox, Info, PackageCheck, type LucideIcon } from "lucide-react";
import type { InboxItem } from "@riavelon/core/db/schema";
import { getAssignment, listEvents } from "@riavelon/core/repos/assignments";
import { listInbox } from "@riavelon/core/repos/inbox";
import { getEmployee } from "@riavelon/core/settings";
import { AnswerBox, ReviewActions } from "@/components/assignments/interactions";
import { MarkAllRead, MarkReadOnView } from "@/components/inbox/inbox-client";
import { RiavelonOrb } from "@/components/riavelon/orb";
import { Badge, Button, EmptyState, Page, PageHeader } from "@/components/ui";
import { cn } from "@/lib/utils";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Inbox" };

const KIND: Record<InboxItem["kind"], { label: string; icon: LucideIcon; color: string }> = {
  question: { label: "Question", icon: HelpCircle, color: "text-warning bg-warning/12" },
  hand_in: { label: "Hand-in", icon: PackageCheck, color: "text-accent bg-accent/12" },
  report: { label: "Report", icon: FileBarChart, color: "text-primary bg-primary/12" },
  failure: { label: "Problem", icon: AlertTriangle, color: "text-danger bg-danger/12" },
  budget: { label: "Budget", icon: CircleDollarSign, color: "text-warning bg-warning/12" },
  info: { label: "Note", icon: Info, color: "text-fg-muted bg-white/[0.06]" },
};

const FILTERS = [
  { id: "all", label: "All" },
  { id: "open", label: "Needs you" },
  { id: "report", label: "Reports" },
  { id: "failure", label: "Problems" },
] as const;

type Filter = (typeof FILTERS)[number]["id"];

const needsYou = (item: InboxItem) => !item.resolvedAt && (item.kind === "question" || item.kind === "hand_in" || item.kind === "failure" || item.kind === "budget");

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ item?: string; filter?: string }> }) {
  const { workspace } = await requireWorkspace();
  const [params, items, employee] = await Promise.all([searchParams, listInbox(workspace.id, 200), getEmployee(workspace.id)]);
  const filter: Filter = FILTERS.some((f) => f.id === params.filter) ? (params.filter as Filter) : "all";
  const visible = items.filter((i) => (filter === "all" ? true : filter === "open" ? needsYou(i) : filter === "failure" ? i.kind === "failure" || i.kind === "budget" : i.kind === filter));
  const selected = visible.find((i) => i.id === params.item) ?? visible[0];
  const unread = items.filter((i) => !i.readAt).length;
  const query = (patch: { item?: string; filter?: string }) => {
    const next = new URLSearchParams();
    const f = patch.filter ?? filter;
    if (f !== "all") next.set("filter", f);
    if (patch.item) next.set("item", patch.item);
    const s = next.toString();
    return s ? `/inbox?${s}` : "/inbox";
  };

  return (
    <Page wide>
      <PageHeader
        eyebrow="Work"
        title="Inbox"
        description={`Messages from ${employee.name}: questions, hand-ins, daily reports and anything that went wrong.`}
        actions={<MarkAllRead disabled={!unread} />}
      />

      <div className="mb-4 flex flex-wrap gap-1.5">
        {FILTERS.map((f) => {
          const n = f.id === "open" ? items.filter(needsYou).length : 0;
          return (
            <Link
              key={f.id}
              href={query({ filter: f.id })}
              className={cn("inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium transition-colors", filter === f.id ? "border-white/20 bg-white/[0.08] text-fg" : "border-border text-fg-muted hover:text-fg")}
            >
              {f.label}
              {n > 0 && <span className="rounded-full bg-warning/20 px-1.5 font-mono text-[10.5px] text-warning">{n}</span>}
            </Link>
          );
        })}
      </div>

      {!visible.length ? (
        <EmptyState icon={<Inbox />} title={filter === "all" ? "Inbox zero" : "Nothing here"} description={`${employee.name} writes here when a question comes up, work is ready, or at the end of each working day.`} />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
          <ul className="glass flex flex-col overflow-hidden rounded-[var(--radius-lg)] lg:max-h-[calc(100dvh-14rem)] lg:overflow-y-auto">
            {visible.map((item) => {
              const k = KIND[item.kind];
              const Icon = k.icon;
              return (
                <li key={item.id} className="border-b border-border/60 last:border-0">
                  <Link href={query({ item: item.id })} className={cn("flex gap-3 px-4 py-3.5 transition-colors hover:bg-white/[0.03]", selected?.id === item.id && "bg-white/[0.05]")}>
                    <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl", k.color)}>
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className={cn("truncate text-[13px]", item.readAt ? "text-fg-muted" : "font-semibold text-fg")}>{item.title}</span>
                        {!item.readAt && <span className="size-1.5 shrink-0 rounded-full bg-primary shadow-[0_0_8px_var(--color-primary)]" />}
                      </span>
                      <span className="mt-0.5 line-clamp-1 text-[12px] text-fg-subtle">{item.body.replace(/[#*_`>]/g, "") || k.label}</span>
                      <span className="mt-1 flex items-center gap-2 text-[11px] text-fg-subtle">
                        {formatDistanceToNowStrict(item.createdAt, { addSuffix: true })}
                        {item.resolvedAt && (item.kind === "question" || item.kind === "hand_in") && <Badge className="py-0">Done</Badge>}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>

          {selected && <Reader item={selected} workspaceId={workspace.id} employee={employee} />}
        </div>
      )}
    </Page>
  );
}

async function Reader({ item, workspaceId, employee }: { item: InboxItem; workspaceId: string; employee: { name: string; hue: number } }) {
  const k = KIND[item.kind];
  const assignment = item.assignmentId ? await getAssignment(workspaceId, item.assignmentId) : undefined;
  let options: string[] = [];
  const openQuestion = item.kind === "question" && !item.resolvedAt && assignment?.status === "waiting";
  if (openQuestion) {
    const question = (await listEvents(workspaceId, assignment!.id)).reverse().find((e) => e.kind === "question");
    options = (question?.data as { options?: string[] } | null)?.options ?? [];
  }

  return (
    <article key={item.id} className="glass min-w-0 rounded-[var(--radius-lg)] p-6 animate-in fade-in-0 duration-200">
      <MarkReadOnView id={item.id} unread={!item.readAt} />
      <header className="mb-5 flex items-start gap-3.5">
        <RiavelonOrb size={40} hue={employee.hue} />
        <div className="min-w-0 flex-1">
          <p className="text-[12px] text-fg-subtle">
            {employee.name} · {k.label} · {format(item.createdAt, "EEE d MMM, HH:mm")}
          </p>
          <h2 className="mt-0.5 text-lg leading-snug font-semibold tracking-tight">{item.title}</h2>
        </div>
      </header>

      {item.body && (
        <div className="prose-riavelon">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{item.body}</ReactMarkdown>
        </div>
      )}

      {openQuestion && <AnswerBox id={assignment!.id} options={options} employeeName={employee.name} />}

      <footer className="mt-6 flex flex-wrap items-center gap-2 border-t border-border pt-5">
        {item.kind === "hand_in" && assignment?.status === "review" && <ReviewActions id={assignment.id} employeeName={employee.name} />}
        {item.href && (
          <Button asChild variant="secondary">
            <Link href={item.href}>
              {assignment ? `Open #${assignment.number}` : "Open"}
              <ArrowUpRight />
            </Link>
          </Button>
        )}
      </footer>
    </article>
  );
}
