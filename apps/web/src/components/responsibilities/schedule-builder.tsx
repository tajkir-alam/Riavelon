"use client";

import { useMemo } from "react";
import { CalendarClock } from "lucide-react";
import type { ResponsibilitySchedule } from "@riavelon/core/domain";
import { describeSchedule, nextRunAt } from "@riavelon/core/schedule";
import { Field, Input, SegmentedControl } from "@/components/ui";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { formatInZone } from "./time";

const WEEKDAYS = [
  { value: 1, short: "Mon" },
  { value: 2, short: "Tue" },
  { value: 3, short: "Wed" },
  { value: 4, short: "Thu" },
  { value: 5, short: "Fri" },
  { value: 6, short: "Sat" },
  { value: 0, short: "Sun" },
];

const DAYS_OF_MONTH = Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: i + 1 > 28 ? `${i + 1} (or last day)` : String(i + 1) }));

export function upcomingRuns(schedule: ResponsibilitySchedule, timezone: string, count = 3, from = new Date()) {
  if (schedule.frequency === "weekly" && !schedule.weekdays.length) return [];
  const runs: Date[] = [];
  let cursor = from;
  for (let i = 0; i < count; i++) {
    cursor = nextRunAt(schedule, timezone, cursor);
    runs.push(cursor);
  }
  return runs;
}

export function ScheduleBuilder({ value, onChange, timezone }: { value: ResponsibilitySchedule; onChange: (value: ResponsibilitySchedule) => void; timezone: string }) {
  const runs = useMemo(() => upcomingRuns(value, timezone), [value, timezone]);
  const set = (patch: Partial<ResponsibilitySchedule>) => onChange({ ...value, ...patch });
  const toggleDay = (day: number) => set({ weekdays: value.weekdays.includes(day) ? value.weekdays.filter((d) => d !== day) : [...value.weekdays, day].sort() });

  return (
    <div className="rounded-[var(--radius-lg)] border border-border bg-white/[0.02] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          size="sm"
          value={value.frequency}
          onChange={(frequency) => set({ frequency, ...(frequency === "weekly" && !value.weekdays.length ? { weekdays: [1] } : {}) })}
          options={[
            { value: "daily", label: "Daily" },
            { value: "weekly", label: "Weekly" },
            { value: "monthly", label: "Monthly" },
          ]}
        />
        <label className="flex items-center gap-2 text-[13px] text-fg-muted">
          at
          <Input type="time" value={value.time} onChange={(e) => e.target.value && set({ time: e.target.value })} className="h-8 w-[112px] rounded-lg px-2.5 font-mono text-[13px]" aria-label="Time of day" />
        </label>
      </div>

      {value.frequency === "weekly" && (
        <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Weekdays">
          {WEEKDAYS.map((day) => {
            const active = value.weekdays.includes(day.value);
            return (
              <button
                key={day.value}
                type="button"
                aria-pressed={active}
                onClick={() => toggleDay(day.value)}
                className={cn(
                  "h-9 w-12 rounded-lg border text-[13px] font-medium transition-all",
                  active ? "border-primary/50 bg-primary/15 text-fg shadow-[0_0_20px_-6px_rgb(139_124_255/0.7)]" : "border-border text-fg-muted hover:border-border-strong hover:text-fg",
                )}
              >
                {day.short}
              </button>
            );
          })}
        </div>
      )}

      {value.frequency === "monthly" && (
        <Field label="Day of the month" className="mt-4 max-w-[220px]">
          <Select size="sm" value={String(value.dayOfMonth)} onValueChange={(v) => set({ dayOfMonth: Number(v) })} options={DAYS_OF_MONTH} />
        </Field>
      )}

      <div className="mt-4 border-t border-border pt-3">
        <div className="flex items-center gap-2 text-[13px] font-medium">
          <CalendarClock className="size-4 text-accent" aria-hidden />
          {describeSchedule(value)}
          <span className="font-normal text-fg-subtle">· {timezone}</span>
        </div>
        {runs.length ? (
          <ol className="mt-2 flex flex-wrap gap-1.5">
            {runs.map((run, i) => (
              <li key={run.toISOString()} className="rounded-md border border-border bg-white/[0.03] px-2 py-1 font-mono text-[11px] text-fg-muted">
                <span className="text-fg-subtle">{i === 0 ? "next" : `+${i}`}</span> {formatInZone(run, timezone)}
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-xs text-warning">Pick at least one weekday.</p>
        )}
      </div>
    </div>
  );
}
