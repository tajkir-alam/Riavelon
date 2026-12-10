"use client";

import { Check } from "lucide-react";
import { PLATFORM_IDS, PLATFORMS, type PlatformId } from "@riavelon/core/domain";
import { cn } from "@/lib/utils";

export function PlatformPicker({ value, onChange, available = PLATFORM_IDS }: { value: PlatformId[]; onChange: (next: PlatformId[]) => void; available?: readonly PlatformId[] }) {
  const toggle = (id: PlatformId) => onChange(value.includes(id) ? value.filter((p) => p !== id) : [...value, id]);
  return (
    <div className="flex flex-wrap gap-1.5">
      {available.map((id) => {
        const on = value.includes(id);
        const info = PLATFORMS[id];
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            onClick={() => toggle(id)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium transition-all",
              on ? "border-white/20 bg-white/[0.08] text-fg" : "border-border text-fg-muted hover:border-border-strong hover:text-fg",
            )}
          >
            <span className="relative grid size-3.5 place-items-center rounded-full" style={{ background: on ? info.color : "transparent", boxShadow: on ? `0 0 12px ${info.color}80` : undefined, border: on ? "none" : `1.5px solid ${info.color}` }}>
              {on && <Check className="size-2.5 text-black/80" strokeWidth={3.5} />}
            </span>
            {info.label}
          </button>
        );
      })}
    </div>
  );
}
