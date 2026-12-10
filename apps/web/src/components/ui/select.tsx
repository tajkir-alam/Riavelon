"use client";

import { Select as S } from "radix-ui";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type SelectOption = { value: string; label: React.ReactNode; icon?: React.ReactNode };

export function Select({ value, onValueChange, options, placeholder, className, size = "md", disabled }: {
  value?: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  className?: string;
  size?: "sm" | "md";
  disabled?: boolean;
}) {
  return (
    <S.Root value={value} onValueChange={onValueChange} disabled={disabled}>
      <S.Trigger
        className={cn(
          "inline-flex w-full items-center justify-between gap-2 rounded-xl border border-border-strong bg-white/[0.03] px-3 text-left text-sm text-fg outline-none transition-colors hover:border-white/20 focus:border-primary/60 data-[placeholder]:text-fg-subtle disabled:opacity-50",
          size === "sm" ? "h-8 rounded-lg text-[13px]" : "h-10",
          className,
        )}
      >
        <S.Value placeholder={placeholder} />
        <S.Icon><ChevronDown className="size-4 text-fg-subtle" /></S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content position="popper" sideOffset={6} className="glass-strong z-[80] max-h-[320px] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl p-1 animate-in fade-in-0 zoom-in-95">
          <S.Viewport>
            {options.map((option) => (
              <S.Item
                key={option.value}
                value={option.value}
                className="relative flex cursor-pointer items-center gap-2 rounded-lg py-2 pr-8 pl-2.5 text-[13px] text-fg-muted outline-none select-none data-[highlighted]:bg-surface-hover data-[highlighted]:text-fg data-[state=checked]:text-fg"
              >
                {option.icon}
                <S.ItemText>{option.label}</S.ItemText>
                <S.ItemIndicator className="absolute right-2"><Check className="size-3.5 text-primary" /></S.ItemIndicator>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}
