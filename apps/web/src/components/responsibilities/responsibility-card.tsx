"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowUpRight, CalendarClock, ChevronDown, History, MoreHorizontal, Pencil, Play, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { describeSchedule } from "@riavelon/core/schedule";
import { getWorkType } from "@riavelon/core/work-types";
import { Badge, Button } from "@/components/ui";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import type { ResponsibilityDTO } from "@/features/responsibilities/dto";
import { runResponsibilityNow, toggleResponsibility } from "@/features/responsibilities/actions";
import { cn, plural } from "@/lib/utils";
import { formatInZone, relativeTo } from "./time";
import { STATUS_LABELS, WorkTypeIcon } from "./work-type-icon";

type Props = {
  item: ResponsibilityDTO;
  timezone: string;
  now: Date;
  canManage: boolean;
  onEdit: () => void;
  onDelete: () => void;
};

export function ResponsibilityCard({ item, timezone, now, canManage, onEdit, onDelete }: Props) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(item.enabled);
  const [showHistory, setShowHistory] = useState(false);
  const [running, startRun] = useTransition();
  const [, startToggle] = useTransition();
  const work = getWorkType(item.type);
  const lastRun = item.runs[0];

  const toggle = (next: boolean) => {
    setEnabled(next);
    startToggle(async () => {
      const result = await toggleResponsibility({ id: item.id, enabled: next });
      if (!result.ok) {
        setEnabled(!next);
        toast.error(result.error);
      } else toast.success(next ? `“${item.name}” resumed` : `“${item.name}” paused`);
    });
  };

  const runNow = () =>
    startRun(async () => {
      const result = await runResponsibilityNow({ id: item.id });
      if (!result.ok) return void toast.error(result.error);
      toast.success(`Assignment #${result.data.number} created`, {
        description: "Riavelon is starting on it now.",
        action: { label: "Open", onClick: () => router.push(`/assignments/${result.data.id}`) },
      });
    });

  return (
    <article className={cn("glass group relative flex flex-col overflow-hidden rounded-[var(--radius-lg)] transition-all", enabled ? "hover:border-border-strong" : "opacity-60 saturate-50")}>
      <div className={cn("pointer-events-none absolute inset-x-0 top-0 h-px", enabled ? "bg-aurora opacity-60" : "bg-border")} />

      <header className="flex items-start gap-3 px-5 pt-5">
        <WorkTypeIcon type={item.type} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-semibold tracking-tight">{item.name}</h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-fg-muted">
            <span>{work.label}</span>
            <span className="text-fg-subtle">·</span>
            <span>{describeSchedule(item.schedule)}</span>
          </p>
        </div>
        {canManage && <Switch checked={enabled} onCheckedChange={toggle} aria-label={enabled ? "Pause responsibility" : "Resume responsibility"} />}
      </header>

      <p className="mx-5 mt-3 line-clamp-3 text-[13px] leading-relaxed text-fg-muted">{item.instruction}</p>

      <dl className="mx-5 mt-4 grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-border bg-border text-xs">
        <div className="bg-bg-elevated/80 px-3 py-2.5">
          <dt className="label-mono">Next</dt>
          <dd className="mt-1 font-medium" suppressHydrationWarning>
            {enabled && item.nextRunAt ? relativeTo(item.nextRunAt, now) : "Paused"}
          </dd>
          {enabled && item.nextRunAt && (
            <dd className="mt-0.5 truncate font-mono text-[10.5px] text-fg-subtle">{formatInZone(item.nextRunAt, timezone)}</dd>
          )}
        </div>
        <div className="bg-bg-elevated/80 px-3 py-2.5">
          <dt className="label-mono">Last</dt>
          {item.lastRunAt ? (
            <>
              <dd className="mt-1 font-medium" suppressHydrationWarning>
                {relativeTo(item.lastRunAt, now)}
              </dd>
              {item.lastAssignmentId && (
                <dd className="mt-0.5">
                  <Link href={`/assignments/${item.lastAssignmentId}`} className="inline-flex items-center gap-0.5 font-mono text-[10.5px] text-accent hover:underline">
                    {lastRun ? `#${lastRun.number}` : "Open"} <ArrowUpRight className="size-3" />
                  </Link>
                </dd>
              )}
            </>
          ) : (
            <dd className="mt-1 text-fg-subtle">Never</dd>
          )}
        </div>
        <div className="bg-bg-elevated/80 px-3 py-2.5">
          <dt className="label-mono">Runs</dt>
          <dd className="mt-1 font-mono text-[15px] font-semibold">{item.runCount}</dd>
        </div>
      </dl>

      {item.runs.length > 0 && (
        <div className="mx-5 mt-3">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            aria-expanded={showHistory}
            className="flex w-full items-center gap-1.5 text-xs text-fg-muted transition-colors hover:text-fg"
          >
            <History className="size-3.5" aria-hidden />
            Run history
            <ChevronDown className={cn("ml-auto size-3.5 transition-transform", showHistory && "rotate-180")} aria-hidden />
          </button>
          {showHistory && (
            <ul className="mt-2 flex flex-col gap-1 animate-in fade-in-0 slide-in-from-top-1">
              {item.runs.map((run) => {
                const status = STATUS_LABELS[run.status];
                return (
                  <li key={run.id}>
                    <Link href={`/assignments/${run.id}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors hover:bg-surface-hover">
                      <span className="font-mono text-fg-subtle">#{run.number}</span>
                      <span className="min-w-0 flex-1 truncate">{run.title}</span>
                      <Badge tone={status.tone} dot>
                        {status.label}
                      </Badge>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      <div className="min-h-4 flex-1" />
      <footer className="flex items-center gap-2 border-t border-border px-5 py-3">
        <span className="flex items-center gap-1.5 text-xs text-fg-subtle">
          <CalendarClock className="size-3.5" aria-hidden />
          {plural(item.runCount, "assignment")} so far
        </span>
        {canManage && (
          <div className="ml-auto flex items-center gap-1">
            <Button size="xs" variant="secondary" onClick={runNow} loading={running}>
              {!running && <Play />}
              Run now
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon-sm" variant="ghost" aria-label="More actions">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onSelect={onEdit}>
                  <Pencil /> Edit
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem destructive onSelect={onDelete}>
                  <Trash2 /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </footer>
    </article>
  );
}
