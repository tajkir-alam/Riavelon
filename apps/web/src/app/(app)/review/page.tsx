import type { Metadata } from "next";
import Link from "next/link";
import { formatDistanceToNowStrict } from "date-fns";
import { ArrowUpRight, ListChecks } from "lucide-react";
import { and, asc, eq } from "@riavelon/core/db/orm";
import { db, schema } from "@riavelon/core/db";
import { getEmployee } from "@riavelon/core/settings";
import { getWorkType } from "@riavelon/core/work-types";
import { Deliverables } from "@/components/assignments/deliverables";
import { QueueKeys, ReviewActions } from "@/components/assignments/interactions";
import { WORK_HUES, WORK_ICONS } from "@/components/assignments/meta";
import { RiavelonOrb } from "@/components/riavelon/orb";
import { Button, EmptyState, Kbd, Page, PageHeader } from "@/components/ui";
import { loadAssignmentDetail } from "@/features/assignments/queries";
import { cn } from "@/lib/utils";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Review" };

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { workspace } = await requireWorkspace();
  const [{ id }, employee, queue] = await Promise.all([
    searchParams,
    getEmployee(workspace.id),
    db.query.assignments.findMany({
      where: and(eq(schema.assignments.workspaceId, workspace.id), eq(schema.assignments.status, "review")),
      orderBy: asc(schema.assignments.handedInAt),
      limit: 100,
    }),
  ]);

  if (!queue.length) {
    return (
      <Page>
        <PageHeader eyebrow="Work" title="Review" description={`Work ${employee.name} handed in waits here for your decision.`} />
        <EmptyState
          icon={<ListChecks />}
          title="You're all caught up"
          description={`Nothing is waiting for review. When ${employee.name} hands in work, approve it or send it back with notes, just like with a junior on your team.`}
          action={
            <Button asChild variant="secondary">
              <Link href="/assignments">See all assignments</Link>
            </Button>
          }
        />
      </Page>
    );
  }

  const index = Math.max(0, queue.findIndex((a) => a.id === id));
  const current = queue[index];
  const detail = await loadAssignmentDetail(workspace.id, current.id);
  const href = (i: number) => (queue[i] ? `/review?id=${queue[i].id}` : undefined);
  const nextAfterDecision = href(index + 1) ?? (index > 0 ? href(index - 1) : "/review");

  return (
    <Page wide>
      <PageHeader
        eyebrow="Work"
        title="Review"
        description={`${queue.length} hand-in${queue.length === 1 ? "" : "s"} waiting for you. Approve to schedule, or send back with notes.`}
        actions={
          <div className="hidden items-center gap-3 text-[12px] text-fg-subtle md:flex">
            <span className="flex items-center gap-1"><Kbd>J</Kbd><Kbd>K</Kbd> navigate</span>
            <span className="flex items-center gap-1"><Kbd>A</Kbd> approve</span>
            <span className="flex items-center gap-1"><Kbd>R</Kbd> request changes</span>
          </div>
        }
      />
      <QueueKeys prevHref={href(index - 1)} nextHref={href(index + 1)} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <nav className="flex flex-col gap-1.5 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto" aria-label="Review queue">
          {queue.map((a, i) => {
            const Icon = WORK_ICONS[a.type];
            return (
              <Link
                key={a.id}
                href={`/review?id=${a.id}`}
                aria-current={i === index ? "page" : undefined}
                className={cn(
                  "flex items-start gap-3 rounded-2xl border p-3 transition-all",
                  i === index ? "glass-strong border-border-strong" : "border-transparent hover:bg-white/[0.03]",
                )}
              >
                <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg" style={{ background: `${WORK_HUES[a.type]}1f`, color: WORK_HUES[a.type] }}>
                  <Icon className="size-3.5" />
                </span>
                <span className="min-w-0">
                  <span className="line-clamp-2 text-[13px] leading-snug font-medium">{a.title}</span>
                  <span className="mt-0.5 block text-[11.5px] text-fg-subtle">
                    #{a.number} · {a.deliverables.length} item{a.deliverables.length === 1 ? "" : "s"} · {a.handedInAt ? formatDistanceToNowStrict(a.handedInAt, { addSuffix: true }) : ""}
                  </span>
                </span>
              </Link>
            );
          })}
        </nav>

        {detail && (
          <article key={current.id} className="min-w-0 animate-in fade-in-0 slide-in-from-right-2 duration-200">
            <div className="glass mb-6 rounded-[var(--radius-lg)] p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="label-mono mb-1.5">
                    {getWorkType(current.type).label} · #{current.number}
                    {current.revisions > 0 ? ` · revision ${current.revisions}` : ""}
                  </p>
                  <h2 className="text-xl font-semibold tracking-tight">{current.title}</h2>
                </div>
                <div className="flex items-center gap-2">
                  <Button asChild variant="ghost" size="md">
                    <Link href={`/assignments/${current.id}`}>
                      Details
                      <ArrowUpRight />
                    </Link>
                  </Button>
                  <ReviewActions id={current.id} employeeName={employee.name} nextHref={nextAfterDecision} hotkeys />
                </div>
              </div>
              {current.handInNote && (
                <div className="mt-4 flex gap-3 border-t border-border pt-4">
                  <RiavelonOrb size={28} hue={employee.hue} />
                  <p className="text-[13.5px] leading-relaxed whitespace-pre-line text-fg-muted">{current.handInNote}</p>
                </div>
              )}
            </div>
            <Deliverables set={detail} />
          </article>
        )}
      </div>
    </Page>
  );
}
