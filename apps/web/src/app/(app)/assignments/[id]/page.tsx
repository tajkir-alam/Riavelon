import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { format, formatDistanceToNowStrict } from "date-fns";
import { ArrowLeft, CalendarClock, CircleDollarSign, Layers, Repeat, RotateCcw } from "lucide-react";
import { PLATFORMS } from "@riavelon/core/domain";
import { getEmployee } from "@riavelon/core/settings";
import { describeBrief, getWorkType } from "@riavelon/core/work-types";
import { AssetThumb } from "@/components/assets/asset-thumb";
import { deliverableCount, Deliverables } from "@/components/assignments/deliverables";
import { AssignmentMenu, CommentBox, ReviewActions } from "@/components/assignments/interactions";
import { PRIORITY_META, STATUS_META, WORK_HUES, WORK_ICONS } from "@/components/assignments/meta";
import { WorkLog } from "@/components/assignments/work-log";
import { RiavelonOrb } from "@/components/riavelon/orb";
import { LiveRefresh } from "@/components/shell/live-refresh";
import { Badge, EmptyState, Page } from "@/components/ui";
import { loadAssignmentDetail } from "@/features/assignments/queries";
import { formatUsd } from "@/lib/utils";
import { requireWorkspace } from "@/server/session";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { workspace } = await requireWorkspace();
  const detail = await loadAssignmentDetail(workspace.id, (await params).id);
  return { title: detail ? `#${detail.assignment.number} ${detail.assignment.title}` : "Assignment" };
}

export default async function AssignmentPage({ params }: Props) {
  const { id } = await params;
  const { workspace } = await requireWorkspace();
  const [detail, employee] = await Promise.all([loadAssignmentDetail(workspace.id, id), getEmployee(workspace.id)]);
  if (!detail) notFound();

  const { assignment: a, events } = detail;
  const work = getWorkType(a.type);
  const Icon = WORK_ICONS[a.type];
  const status = STATUS_META[a.status];
  const lastQuestion = [...events].reverse().find((e) => e.kind === "question");
  const lastError = [...events].reverse().find((e) => e.kind === "error");
  const blocked = a.status === "waiting" && Boolean(lastError) && (!lastQuestion || lastError!.createdAt > lastQuestion.createdAt);
  const brief = describeBrief(a.type, a.brief);
  const references = a.brief.referenceAssetIds.map((rid) => detail.assets[rid]).filter(Boolean);
  const count = deliverableCount(detail);
  const rendering = detail.designs.some((d) => !d.renderAssetId) || detail.videos.some((v) => v.renderStatus === "queued" || v.renderStatus === "rendering");

  return (
    <Page>
      <LiveRefresh active={a.working || a.status === "todo" || rendering} intervalMs={a.working ? 3000 : 5000} />
      <Link href="/assignments" className="mb-5 inline-flex items-center gap-1.5 text-[13px] text-fg-muted transition-colors hover:text-fg">
        <ArrowLeft className="size-3.5" />
        Assignments
      </Link>

      <header className="mb-7 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-2.5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium" style={{ background: `${WORK_HUES[a.type]}1f`, color: WORK_HUES[a.type] }}>
              <Icon className="size-3.5" />
              {work.label}
            </span>
            <Badge tone={status.tone} dot>
              {status.label}
            </Badge>
            {a.priority !== "normal" && <Badge tone={PRIORITY_META[a.priority].tone}>{PRIORITY_META[a.priority].label} priority</Badge>}
            {a.source === "responsibility" && (
              <Badge tone="primary">
                <Repeat />
                Recurring duty
              </Badge>
            )}
          </div>
          <h1 className="text-[26px] leading-tight font-semibold tracking-tight">
            <span className="mr-2 font-mono text-fg-subtle">#{a.number}</span>
            {a.title}
          </h1>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-fg-muted">
            <span>Assigned {formatDistanceToNowStrict(a.createdAt, { addSuffix: true })}</span>
            {a.dueAt && (
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="size-3.5" />
                Due {format(a.dueAt, "EEE d MMM, HH:mm")}
              </span>
            )}
            {a.revisions > 0 && (
              <span className="inline-flex items-center gap-1">
                <RotateCcw className="size-3.5" />
                {a.revisions} revision{a.revisions === 1 ? "" : "s"}
              </span>
            )}
            {detail.costUsd > 0 && (
              <span className="inline-flex items-center gap-1" title={`${detail.runs} work sessions`}>
                <CircleDollarSign className="size-3.5" />
                {formatUsd(detail.costUsd)} AI cost
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {a.status === "review" && <ReviewActions id={a.id} employeeName={employee.name} />}
          <AssignmentMenu id={a.id} canCancel={!["done", "cancelled"].includes(a.status)} canRetry={!a.working && ["todo", "waiting", "in_progress", "cancelled"].includes(a.status)} />
        </div>
      </header>

      {a.status === "review" && a.handInNote && (
        <div className="glass glow-border mb-7 flex gap-4 rounded-[var(--radius-lg)] p-5">
          <RiavelonOrb size={40} hue={employee.hue} />
          <div className="min-w-0">
            <p className="label-mono mb-1.5">Hand-in note from {employee.name}</p>
            <p className="text-[14px] leading-relaxed whitespace-pre-line">{a.handInNote}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section className="min-w-0">
          <h2 className="mb-4 flex items-center gap-2 text-[15px] font-semibold">
            <Layers className="size-4 text-fg-muted" />
            Deliverables
          </h2>
          {count ? (
            <Deliverables set={detail} />
          ) : (
            <EmptyState
              icon={<RiavelonOrb size={22} hue={employee.hue} state={a.working ? "working" : "idle"} />}
              title={a.working ? `${employee.name} is working on it` : a.status === "todo" ? "Queued" : "Nothing produced yet"}
              description={a.working ? "Deliverables appear here as soon as they're created. Follow along in the work log." : a.status === "todo" ? `${employee.name} picks this up within a minute.` : undefined}
            />
          )}
        </section>

        <aside className="flex min-w-0 flex-col gap-5">
          <section className="glass rounded-[var(--radius-lg)] p-5">
            <h2 className="label-mono mb-3">Brief</h2>
            <dl className="flex flex-col gap-2.5 text-[13px]">
              {brief.map((row) => (
                <div key={row.label} className="grid grid-cols-[120px_1fr] gap-3">
                  <dt className="text-fg-subtle">{row.label}</dt>
                  <dd className="whitespace-pre-line">{row.value}</dd>
                </div>
              ))}
              {a.brief.platforms.length > 0 && (
                <div className="grid grid-cols-[120px_1fr] gap-3">
                  <dt className="text-fg-subtle">Platforms</dt>
                  <dd className="flex flex-wrap gap-1.5">
                    {a.brief.platforms.map((p) => (
                      <span key={p} className="inline-flex items-center gap-1.5 text-[12.5px]">
                        <span className="size-2 rounded-full" style={{ background: PLATFORMS[p].color }} />
                        {PLATFORMS[p].label}
                      </span>
                    ))}
                  </dd>
                </div>
              )}
            </dl>
            {a.brief.instructions && <p className="mt-4 border-t border-border pt-4 text-[13px] leading-relaxed whitespace-pre-line text-fg-muted">{a.brief.instructions}</p>}
            {references.length > 0 && (
              <div className="mt-4 grid grid-cols-4 gap-2 border-t border-border pt-4">
                {references.map((asset) => (
                  <a key={asset.id} href={asset.url} target="_blank" rel="noreferrer" className="aspect-square overflow-hidden rounded-lg ring-1 ring-white/10">
                    <AssetThumb asset={asset} className="size-full" />
                  </a>
                ))}
              </div>
            )}
          </section>

          <section className="glass rounded-[var(--radius-lg)] p-5">
            <h2 className="label-mono mb-4">Work log</h2>
            <WorkLog
              assignmentId={a.id}
              events={events}
              employee={{ name: employee.name, hue: employee.hue }}
              waiting={a.status === "waiting"}
              blocked={blocked}
              working={a.working}
              currentStep={a.currentStep}
            />
            <div className="mt-5 border-t border-border pt-4">
              <CommentBox id={a.id} />
            </div>
          </section>
        </aside>
      </div>
    </Page>
  );
}
