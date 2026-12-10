"use client";

import { Switch as S } from "radix-ui";
import { cn } from "@/lib/utils";

export function Switch({ className, ...props }: React.ComponentProps<typeof S.Root>) {
  return (
    <S.Root
      className={cn(
        "relative inline-flex h-[22px] w-[38px] shrink-0 cursor-pointer items-center rounded-full border border-border-strong bg-white/[0.06] transition-colors data-[state=checked]:border-transparent data-[state=checked]:bg-aurora disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <S.Thumb className="block size-4 translate-x-[3px] rounded-full bg-white shadow-md transition-transform data-[state=checked]:translate-x-[18px]" />
    </S.Root>
  );
}
