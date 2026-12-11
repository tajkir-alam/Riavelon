"use client";

import { Eye, Rocket, ShieldCheck } from "lucide-react";
import { Slider as S } from "radix-ui";
import type { EmployeeProfile, TrustLevel } from "@riavelon/core/domain";
import { RiavelonOrb } from "@/components/riavelon/orb";
import { Field, Input } from "@/components/ui";
import { cn } from "@/lib/utils";
import { TimezoneSelect } from "./timezone-select";

export const TRUST_LEVELS: { id: TrustLevel; label: string; icon: typeof Eye; summary: string; detail: string }[] = [
  { id: "supervised", label: "Supervised", icon: Eye, summary: "You review everything", detail: "Every hand-in waits for your approval. Nothing is published until you say so. Best for the first weeks." },
  { id: "trusted", label: "Trusted", icon: ShieldCheck, summary: "Quick reviews", detail: "Riavelon still hands in for review, with sharper notes so approving takes seconds. For when you mostly agree with the work." },
  { id: "autonomous", label: "Autonomous", icon: Rocket, summary: "Riavelon ships on its own", detail: "Hand-ins are approved automatically and scheduled posts publish without a check. Riavelon becomes more conservative. You can still edit anything." },
];

export function TrustPicker({ value, onChange }: { value: TrustLevel; onChange: (v: TrustLevel) => void }) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
      {TRUST_LEVELS.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            aria-pressed={active}
            className={cn(
              "relative flex flex-col gap-2 overflow-hidden rounded-2xl border p-4 text-left transition",
              active ? "border-primary/50 bg-primary/[0.08] shadow-[0_0_40px_-12px_rgb(139_124_255/0.6)]" : "border-border bg-white/[0.02] hover:border-border-strong",
            )}
          >
            <div className="flex items-center gap-2">
              <span className={cn("grid size-8 place-items-center rounded-lg ring-1 ring-white/10", active ? "bg-aurora text-white" : "bg-white/[0.04] text-fg-muted")}>
                <t.icon className="size-4" />
              </span>
              <div>
                <div className="text-sm font-semibold">{t.label}</div>
                <div className="text-[11px] text-fg-subtle">{t.summary}</div>
              </div>
            </div>
            <p className="text-[12.5px] leading-relaxed text-fg-muted">{t.detail}</p>
          </button>
        );
      })}
    </div>
  );
}

const HUE_GRADIENT = "linear-gradient(90deg, hsl(0 90% 65%), hsl(60 90% 60%), hsl(120 80% 55%), hsl(180 85% 55%), hsl(240 90% 68%), hsl(300 90% 68%), hsl(359 90% 65%))";

export function HuePicker({ value, onChange, name }: { value: number; onChange: (v: number) => void; name: string }) {
  return (
    <div className="flex items-center gap-5">
      <RiavelonOrb size={64} hue={value} state="working" />
      <div className="flex-1">
        <div className="mb-2 flex items-center justify-between text-[13px]">
          <span className="font-medium">{name || "Riavelon"}&apos;s aura</span>
          <span className="font-mono text-xs text-fg-subtle">{value}°</span>
        </div>
        <S.Root value={[value]} min={0} max={359} step={1} onValueChange={([h]) => onChange(h)} className="relative flex h-5 w-full touch-none items-center select-none">
          <S.Track className="relative h-2 grow rounded-full" style={{ background: HUE_GRADIENT }}>
            <S.Range className="absolute h-full" />
          </S.Track>
          <S.Thumb aria-label="Aura colour" className="block size-5 cursor-grab rounded-full border-2 border-white shadow-lg outline-none active:cursor-grabbing" style={{ background: `hsl(${value} 90% 65%)` }} />
        </S.Root>
      </div>
    </div>
  );
}

export function ShiftFields({ value, onChange }: { value: Pick<EmployeeProfile, "timezone" | "workStart" | "workEnd">; onChange: (patch: Partial<EmployeeProfile>) => void }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_9rem_9rem]">
      <Field label="Timezone" hint="Schedules, reports and posting times use this.">
        <TimezoneSelect value={value.timezone} onChange={(timezone) => onChange({ timezone })} />
      </Field>
      <Field label="Starts">
        <Input type="time" value={value.workStart} onChange={(e) => onChange({ workStart: e.target.value })} />
      </Field>
      <Field label="Ends" hint="Daily report at end of shift.">
        <Input type="time" value={value.workEnd} onChange={(e) => onChange({ workEnd: e.target.value })} />
      </Field>
    </div>
  );
}
