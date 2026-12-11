"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { KanbanSquare, List, Plus, Search } from "lucide-react";
import type { AssignmentStatus, AssignmentType } from "@riavelon/core/db/schema";
import { WORK_TYPES } from "@riavelon/core/work-types";
import { useShell } from "@/components/shell/shell-context";
import { useUi } from "@/components/shell/ui-store";
import { Badge, Button, EmptyState, Input, SegmentedControl } from "@/components/ui";
import { Select } from "@/components/ui/select";
import type { BoardCard } from "@/features/assignments/queries";
import { cn } from "@/lib/utils";
import { AssignmentCard } from "./assignment-card";
import { STATUS_META, WORK_ICONS } from "./meta";

const COLUMNS: { status: AssignmentStatus; hint: string }[] = [
  { status: "todo", hint: "Picked up within a minute" },
  { status: "in_progress", hint: "Riavelon is on it" },
  { status: "waiting", hint: "Riavelon needs your input" },
  { status: "review", hint: "Approve or request changes" },
  { status: "done", hint: "Last 30 days" },
];

export function AssignmentBoard({ cards }: { cards: BoardCard[] }) {
  const { employee } = useShell();
  const openAssign = useUi((s) => s.openAssign);
  const [view, setView] = useState<"board" | "list">("board");
  const [query, setQuery] = useState("");
  const [type, setType] = useState<"all" | AssignmentType>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cards.filter((c) => (type === "all" || c.type === type) && (!q || c.title.toLowerCase().includes(q) || `#${c.number}` === q));
  }, [cards, query, type]);

  if (!cards.length) {
    return (
      <EmptyState
        icon={<KanbanSquare />}
        title={`${employee.name} has nothing assigned yet`}
        description="Give a brief like you would to a new hire: posts for a launch, a poster, a reel, a content plan. Work shows up here as it moves from queued to ready for review."
        action={
          <Button variant="primary" onClick={() => openAssign()}>
            <Plus />
            Assign the first task
          </Button>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search assignments" className="h-9 pl-9" />
        </div>
        <Select
          size="sm"
          className="w-44"
          value={type}
          onValueChange={(v) => setType(v as typeof type)}
          options={[{ value: "all", label: "All work types" }, ...WORK_TYPES.map((w) => {
            const Icon = WORK_ICONS[w.id];
            return { value: w.id, label: w.label, icon: <Icon className="size-3.5" /> };
          })]}
        />
        <SegmentedControl
          size="sm"
          className="ml-auto"
          value={view}
          onChange={setView}
          options={[
            { value: "board", label: "Board", icon: <KanbanSquare /> },
            { value: "list", label: "List", icon: <List /> },
          ]}
        />
      </div>

      {view === "board" ? (
        <div className="-mx-4 snap-x snap-mandatory scroll-px-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:-mx-8 lg:snap-none lg:px-8">
          <div className="grid w-max auto-cols-[min(82vw,300px)] grid-flow-col gap-4 lg:w-auto lg:min-w-[1100px] lg:grid-flow-row lg:grid-cols-5">
            {COLUMNS.map(({ status, hint }) => {
              const items = filtered.filter((c) => c.status === status || (status === "done" && c.status === "cancelled"));
              return (
                <section key={status} className="flex min-h-[320px] snap-start flex-col rounded-[var(--radius-lg)] border border-border bg-white/[0.015] p-2.5">
                  <header className="mb-2.5 flex items-center gap-2 px-1.5 pt-1">
                    <span className={cn("size-2 rounded-full", { todo: "bg-fg-subtle", in_progress: "bg-primary", waiting: "bg-warning", review: "bg-accent", done: "bg-success", cancelled: "bg-fg-subtle" }[status])} />
                    <h2 className="text-[13px] font-semibold">{STATUS_META[status].column}</h2>
                    <span className="font-mono text-[11px] text-fg-subtle">{items.length}</span>
                  </header>
                  <p className="mb-2.5 px-1.5 text-[11.5px] text-fg-subtle">{hint}</p>
                  <div className="flex flex-col gap-2">
                    {items.map((card) => (
                      <AssignmentCard key={card.id} card={card} hue={employee.hue} />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="glass overflow-hidden rounded-[var(--radius-lg)]">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-border text-[11px] tracking-wider text-fg-subtle uppercase">
              <tr>
                <th className="px-4 py-3 font-medium">Assignment</th>
                <th className="hidden px-4 py-3 font-medium md:table-cell">Type</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="hidden px-4 py-3 font-medium lg:table-cell">Due</th>
                <th className="hidden px-4 py-3 font-medium sm:table-cell">Updated</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => {
                const Icon = WORK_ICONS[c.type];
                return (
                  <tr key={c.id} className="border-b border-border/60 transition-colors last:border-0 hover:bg-white/[0.025]">
                    <td className="px-4 py-3">
                      <Link href={`/assignments/${c.id}`} className="flex items-center gap-2 font-medium hover:text-accent">
                        <span className="font-mono text-[11.5px] text-fg-subtle">#{c.number}</span>
                        <span className="truncate">{c.title}</span>
                      </Link>
                      {c.working && <p className="mt-0.5 truncate text-[12px] text-[#c9c1ff]">{c.currentStep ?? "Working…"}</p>}
                    </td>
                    <td className="hidden px-4 py-3 text-fg-muted md:table-cell">
                      <span className="inline-flex items-center gap-1.5">
                        <Icon className="size-3.5" />
                        {WORK_TYPES.find((w) => w.id === c.type)?.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={STATUS_META[c.status].tone} dot>
                        {STATUS_META[c.status].label}
                      </Badge>
                    </td>
                    <td className="hidden px-4 py-3 text-fg-muted lg:table-cell">{c.dueAt ? c.dueAt.toLocaleDateString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—"}</td>
                    <td className="hidden px-4 py-3 text-fg-subtle sm:table-cell">{c.updatedAt.toLocaleDateString(undefined, { month: "short", day: "numeric" })}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
