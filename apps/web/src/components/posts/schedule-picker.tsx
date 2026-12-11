"use client";

import { formatDistanceToNowStrict } from "date-fns";
import { CalendarClock, X } from "lucide-react";
import { zonedParts } from "@riavelon/core/schedule";
import { Button, fieldClass } from "@/components/ui";
import { cn } from "@/lib/utils";
import { fromLocalInputs, toLocalInputs, zoneLabel } from "./time";

const pad = (n: number) => String(n).padStart(2, "0");
const isPast = (iso: string | null) => (iso ? new Date(iso).getTime() < Date.now() : false);

function quickPicks(timeZone: string) {
  const now = zonedParts(new Date(), timeZone);
  const base = new Date(Date.UTC(now.year, now.month - 1, now.day));
  const day = (offset: number) => {
    const d = new Date(base.getTime() + offset * 86_400_000);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  };
  const toMonday = ((8 - now.weekday) % 7) || 7;
  const picks = [
    { label: "Tomorrow 9:00", date: day(1), time: "09:00" },
    { label: "Tomorrow 18:00", date: day(1), time: "18:00" },
    { label: "Next Monday 10:00", date: day(toMonday), time: "10:00" },
  ];
  if (now.hour < 17) picks.unshift({ label: "Today 18:00", date: day(0), time: "18:00" });
  return picks;
}

export function SchedulePicker({ value, onChange, timeZone, disabled }: { value: string | null; onChange: (iso: string | null) => void; timeZone: string; disabled?: boolean }) {
  const local = toLocalInputs(value, timeZone);
  const set = (date: string, time: string) => onChange(fromLocalInputs(date, time, timeZone));
  const past = isPast(value);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input type="date" value={local.date} disabled={disabled} onChange={(e) => (e.target.value ? set(e.target.value, local.time || "10:00") : onChange(null))} className={cn(fieldClass, "h-10 w-auto [color-scheme:dark]")} aria-label="Publish date" />
        <input type="time" value={local.time} disabled={disabled || !local.date} onChange={(e) => set(local.date, e.target.value)} className={cn(fieldClass, "h-10 w-auto [color-scheme:dark]")} aria-label="Publish time" step={300} />
        <span className="rounded-lg bg-white/[0.04] px-2 py-1 font-mono text-[11px] text-fg-subtle">{zoneLabel(timeZone)}</span>
        {value && !disabled && (
          <Button variant="ghost" size="icon-sm" onClick={() => onChange(null)} aria-label="Clear schedule"><X /></Button>
        )}
      </div>
      {!disabled && (
        <div className="flex flex-wrap gap-1.5">
          {quickPicks(timeZone).map((p) => (
            <button key={p.label} type="button" onClick={() => set(p.date, p.time)} className="rounded-lg border border-border px-2.5 py-1 text-[12px] text-fg-muted transition-colors hover:border-border-strong hover:bg-surface-hover hover:text-fg">
              {p.label}
            </button>
          ))}
        </div>
      )}
      <p suppressHydrationWarning className={cn("flex items-center gap-1.5 text-xs", past ? "text-warning" : "text-fg-subtle")}>
        <CalendarClock className="size-3.5" />
        {!value ? "Not scheduled yet. Pick a slot or publish it right away." : past ? "This time is in the past." : `Goes out in ${formatDistanceToNowStrict(new Date(value))} (${timeZone}).`}
      </p>
    </div>
  );
}
