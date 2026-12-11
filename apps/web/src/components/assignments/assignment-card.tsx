import Link from "next/link";
import { formatDistanceToNowStrict } from "date-fns";
import { CalendarClock, Layers, Repeat, RotateCcw } from "lucide-react";
import { RiavelonOrb } from "@/components/riavelon/orb";
import { Badge } from "@/components/ui";
import type { BoardCard } from "@/features/assignments/queries";
import { cn } from "@/lib/utils";
import { PRIORITY_META, WORK_HUES, WORK_ICONS } from "./meta";

export function AssignmentCard({ card, hue, compact }: { card: BoardCard; hue: number; compact?: boolean }) {
  const Icon = WORK_ICONS[card.type];
  const overdue = card.dueAt && card.dueAt < new Date() && !["done", "cancelled", "review"].includes(card.status);
  return (
    <Link
      href={`/assignments/${card.id}`}
      className={cn(
        "group glass relative block overflow-hidden rounded-2xl p-3.5 transition-all hover:-translate-y-0.5 hover:border-border-strong",
        card.working && "glow-border",
        card.status === "cancelled" && "opacity-55",
      )}
    >
      <div className="pointer-events-none absolute inset-y-0 left-0 w-[3px]" style={{ background: WORK_HUES[card.type] }} />
      <div className="flex items-center gap-2 text-[11.5px] text-fg-subtle">
        <Icon className="size-3.5" style={{ color: WORK_HUES[card.type] }} />
        <span className="font-mono">#{card.number}</span>
        {card.source === "responsibility" && (
          <span className="inline-flex items-center gap-1" title="Created by a recurring responsibility">
            <Repeat className="size-3" />
          </span>
        )}
        {card.priority !== "normal" && card.priority !== "low" && (
          <Badge tone={PRIORITY_META[card.priority].tone} className="ml-auto">
            {PRIORITY_META[card.priority].label}
          </Badge>
        )}
      </div>
      <p className="mt-1.5 line-clamp-2 text-[13.5px] leading-snug font-medium text-fg">{card.title}</p>

      {card.working && (
        <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-primary/10 px-2.5 py-1.5 text-[12px] text-[#c9c1ff]">
          <RiavelonOrb size={16} hue={hue} state="working" />
          <span className="truncate">{card.currentStep ?? "Working…"}</span>
        </div>
      )}

      {!compact && (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-fg-subtle">
          {card.dueAt && (
            <span suppressHydrationWarning className={cn("inline-flex items-center gap-1", overdue && "text-danger")}>
              <CalendarClock className="size-3" />
              {overdue ? "Overdue" : `Due ${formatDistanceToNowStrict(card.dueAt, { addSuffix: true })}`}
            </span>
          )}
          {card.deliverableCount > 0 && (
            <span className="inline-flex items-center gap-1">
              <Layers className="size-3" />
              {card.deliverableCount}
            </span>
          )}
          {card.revisions > 0 && (
            <span className="inline-flex items-center gap-1">
              <RotateCcw className="size-3" />
              Round {card.revisions + 1}
            </span>
          )}
          <span suppressHydrationWarning className="ml-auto">{formatDistanceToNowStrict(card.updatedAt, { addSuffix: true })}</span>
        </div>
      )}
    </Link>
  );
}
