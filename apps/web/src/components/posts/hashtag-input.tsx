"use client";

import { useState } from "react";
import { Hash, X } from "lucide-react";
import { normalizeHashtag } from "@riavelon/core/publishing";
import { fieldClass } from "@/components/ui";
import { cn } from "@/lib/utils";

export function HashtagInput({ value, onChange, disabled, max = 30 }: { value: string[]; onChange: (tags: string[]) => void; disabled?: boolean; max?: number }) {
  const [input, setInput] = useState("");

  const commit = (raw: string) => {
    const tags = raw.split(/[\s,]+/).map(normalizeHashtag).filter(Boolean);
    if (!tags.length) return;
    const lower = new Set(value.map((t) => t.toLowerCase()));
    onChange([...value, ...tags.filter((t) => !lower.has(t.toLowerCase()))].slice(0, max));
    setInput("");
  };

  return (
    <div className={cn(fieldClass, "flex min-h-10 flex-wrap items-center gap-1.5 py-1.5", disabled && "opacity-50")}>
      {value.map((tag) => (
        <span key={tag} className="inline-flex items-center gap-1 rounded-lg border border-primary/25 bg-primary/10 py-0.5 pr-1 pl-2 text-[12.5px] text-[#c9c2ff]">
          #{tag}
          {!disabled && (
            <button type="button" onClick={() => onChange(value.filter((t) => t !== tag))} className="rounded p-0.5 text-[#c9c2ff]/70 hover:bg-white/10 hover:text-white" aria-label={`Remove #${tag}`}>
              <X className="size-3" />
            </button>
          )}
        </span>
      ))}
      <span className="flex min-w-[140px] flex-1 items-center gap-1">
        {value.length === 0 && <Hash className="size-3.5 text-fg-subtle" />}
        <input
          value={input}
          disabled={disabled}
          onChange={(e) => (/[\s,]$/.test(e.target.value) ? commit(e.target.value) : setInput(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit(input);
            } else if (e.key === "Backspace" && !input && value.length) onChange(value.slice(0, -1));
          }}
          onBlur={() => commit(input)}
          onPaste={(e) => {
            e.preventDefault();
            commit(e.clipboardData.getData("text"));
          }}
          placeholder={value.length ? "Add more…" : "Type a hashtag and press Enter"}
          className="h-7 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-fg-subtle"
        />
      </span>
    </div>
  );
}
