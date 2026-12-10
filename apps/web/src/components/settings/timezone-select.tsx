"use client";

import { Command } from "cmdk";
import { useMemo, useState } from "react";
import { Check, ChevronDown, Globe } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

function zones(): string[] {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return ["UTC"];
  }
}

function offsetLabel(tz: string) {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "shortOffset" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName");
    return part?.value.replace("GMT", "UTC") ?? "";
  } catch {
    return "";
  }
}

export function browserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function TimezoneSelect({ value, onChange, className }: { value: string; onChange: (tz: string) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  const all = useMemo(() => {
    const list = zones();
    return (list.includes("UTC") ? list : ["UTC", ...list]).map((tz) => ({ tz, label: tz.replaceAll("_", " "), offset: offsetLabel(tz) }));
  }, []);
  const current = all.find((z) => z.tz === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex h-10 w-full items-center gap-2 rounded-xl border border-border-strong bg-white/[0.03] px-3 text-left text-sm outline-none transition-colors hover:border-white/20 focus:border-primary/60",
            className,
          )}
        >
          <Globe className="size-4 text-fg-subtle" />
          <span className="flex-1 truncate">{current?.label ?? value}</span>
          {current?.offset && <span className="font-mono text-[11px] text-fg-subtle">{current.offset}</span>}
          <ChevronDown className="size-4 text-fg-subtle" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-72 p-0">
        <Command loop>
          <Command.Input autoFocus placeholder="Search city or region…" className="h-11 w-full border-b border-border bg-transparent px-3.5 text-sm outline-none placeholder:text-fg-subtle" />
          <Command.List className="max-h-72 overflow-y-auto p-1">
            <Command.Empty className="px-3 py-6 text-center text-sm text-fg-muted">No timezone found.</Command.Empty>
            {all.map((z) => (
              <Command.Item
                key={z.tz}
                value={`${z.label} ${z.offset}`}
                onSelect={() => {
                  onChange(z.tz);
                  setOpen(false);
                }}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-fg-muted data-[selected=true]:bg-surface-hover data-[selected=true]:text-fg"
              >
                <Check className={cn("size-3.5 text-primary", z.tz === value ? "opacity-100" : "opacity-0")} />
                <span className="flex-1 truncate">{z.label}</span>
                <span className="font-mono text-[11px] text-fg-subtle">{z.offset}</span>
              </Command.Item>
            ))}
          </Command.List>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
