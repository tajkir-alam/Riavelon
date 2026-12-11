"use client";

import { Plus } from "lucide-react";
import { describeSchedule } from "@riavelon/core/schedule";
import type { ResponsibilityPreset } from "@/features/responsibilities/presets";
import { WORK_TYPE_ICONS } from "./work-type-icon";

export function PresetGallery({ presets, onPick, disabled }: { presets: ResponsibilityPreset[]; onPick: (preset: ResponsibilityPreset) => void; disabled?: boolean }) {
  return (
    <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
      {presets.map((preset) => {
        const Icon = WORK_TYPE_ICONS[preset.type];
        return (
          <li key={preset.id}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(preset)}
              className="group relative flex h-full w-full items-start gap-3 overflow-hidden rounded-[var(--radius-md)] border border-dashed border-border-strong bg-white/[0.015] p-3.5 text-left transition-all hover:border-primary/50 hover:bg-primary/[0.06] disabled:pointer-events-none disabled:opacity-50"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white/[0.05] text-fg-muted ring-1 ring-white/10 transition-colors group-hover:text-primary">
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold">{preset.name}</span>
                <span className="mt-0.5 block text-xs text-fg-muted">{preset.blurb}</span>
                <span className="mt-1.5 block font-mono text-[10.5px] text-fg-subtle">{describeSchedule(preset.schedule)}</span>
              </span>
              <Plus className="size-4 shrink-0 text-fg-subtle transition-transform group-hover:rotate-90 group-hover:text-primary" aria-hidden />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
