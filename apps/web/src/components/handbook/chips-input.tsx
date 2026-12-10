"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { fieldClass } from "@/components/ui";
import { cn } from "@/lib/utils";

export function ChipsInput({
  value,
  onChange,
  suggestions = [],
  placeholder = "Type and press Enter",
  max = 20,
  prefix,
  className,
}: {
  value: string[];
  onChange: (value: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
  max?: number;
  prefix?: string;
  className?: string;
}) {
  const [draft, setDraft] = useState("");
  const clean = (v: string) => (prefix ? v.replace(new RegExp(`^\\${prefix}+`), "") : v).trim();

  const add = (raw: string) => {
    const items = raw.split(",").map(clean).filter(Boolean);
    const next = [...value];
    for (const item of items) if (!next.some((v) => v.toLowerCase() === item.toLowerCase()) && next.length < max) next.push(item);
    onChange(next);
    setDraft("");
  };

  const remaining = suggestions.filter((s) => !value.some((v) => v.toLowerCase() === s.toLowerCase()));

  return (
    <div className={cn("flex flex-col gap-2.5", className)}>
      <div className={cn(fieldClass, "flex min-h-11 flex-wrap items-center gap-1.5 px-2 py-1.5")}>
        {value.map((item) => (
          <span key={item} className="inline-flex items-center gap-1 rounded-lg border border-primary/25 bg-primary/10 py-1 pr-1 pl-2.5 text-[13px] text-fg">
            {prefix}
            {item}
            <button type="button" aria-label={`Remove ${item}`} onClick={() => onChange(value.filter((v) => v !== item))} className="rounded-md p-0.5 text-fg-subtle hover:bg-white/10 hover:text-fg">
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          value={draft}
          onChange={(e) => (e.target.value.endsWith(",") ? add(e.target.value) : setDraft(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (draft.trim()) add(draft);
            } else if (e.key === "Backspace" && !draft && value.length) onChange(value.slice(0, -1));
          }}
          onBlur={() => draft.trim() && add(draft)}
          placeholder={value.length >= max ? "" : placeholder}
          disabled={value.length >= max}
          className="h-7 min-w-36 flex-1 bg-transparent px-1.5 text-sm outline-none placeholder:text-fg-subtle"
        />
      </div>
      {remaining.length > 0 && value.length < max && (
        <div className="flex flex-wrap gap-1.5">
          {remaining.slice(0, 12).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => add(s)}
              className="inline-flex items-center gap-1 rounded-full border border-dashed border-border-strong px-2.5 py-1 text-xs text-fg-muted transition-colors hover:border-primary/50 hover:bg-primary/5 hover:text-fg"
            >
              <Plus className="size-3" />
              {prefix}
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ListEditor({ value, onChange, placeholder, max = 20, tone = "neutral" }: { value: string[]; onChange: (value: string[]) => void; placeholder: string; max?: number; tone?: "neutral" | "success" | "danger" }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const v = draft.trim();
    if (!v || value.length >= max) return;
    onChange([...value, v]);
    setDraft("");
  };
  const dot = { neutral: "bg-fg-subtle", success: "bg-success", danger: "bg-danger" }[tone];
  return (
    <div className="flex flex-col gap-2">
      {value.map((item, i) => (
        <div key={`${i}-${item}`} className="group flex items-start gap-2.5 rounded-xl border border-border bg-white/[0.02] px-3 py-2">
          <span className={cn("mt-[7px] size-1.5 shrink-0 rounded-full", dot)} />
          <input
            value={item}
            onChange={(e) => onChange(value.map((v, j) => (j === i ? e.target.value : v)))}
            onBlur={(e) => !e.target.value.trim() && onChange(value.filter((_, j) => j !== i))}
            className="flex-1 bg-transparent text-sm outline-none"
          />
          <button type="button" aria-label="Remove" onClick={() => onChange(value.filter((_, j) => j !== i))} className="rounded-md p-0.5 text-fg-subtle opacity-0 transition group-hover:opacity-100 hover:text-fg">
            <X className="size-3.5" />
          </button>
        </div>
      ))}
      {value.length < max && (
        <div className="flex items-center gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
            placeholder={placeholder}
            className={cn(fieldClass, "h-10")}
          />
          <button type="button" onClick={add} disabled={!draft.trim()} className="grid size-10 shrink-0 place-items-center rounded-xl border border-border-strong text-fg-muted transition hover:bg-surface-hover hover:text-fg disabled:opacity-40">
            <Plus className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}
