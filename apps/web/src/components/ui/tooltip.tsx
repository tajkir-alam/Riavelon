"use client";

import { Tooltip as T } from "radix-ui";

export const TooltipProvider = T.Provider;

export function Tooltip({ content, children, side = "top" }: { content: React.ReactNode; children: React.ReactNode; side?: "top" | "right" | "bottom" | "left" }) {
  return (
    <T.Root delayDuration={250}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content side={side} sideOffset={6} className="z-[90] rounded-lg border border-white/10 bg-[#14162a] px-2.5 py-1.5 text-xs text-fg shadow-xl data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0">
          {content}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
