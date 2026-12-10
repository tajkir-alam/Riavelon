"use client";

import { Slider as S } from "radix-ui";
import { cn } from "@/lib/utils";

export function Slider({ className, ...props }: React.ComponentProps<typeof S.Root>) {
  return (
    <S.Root className={cn("relative flex h-5 w-full touch-none items-center select-none", className)} {...props}>
      <S.Track className="relative h-1.5 grow overflow-hidden rounded-full bg-white/[0.08]">
        <S.Range className="absolute h-full bg-aurora" />
      </S.Track>
      {(props.value ?? props.defaultValue ?? [0]).map((_, i) => (
        <S.Thumb key={i} className="block size-4 cursor-grab rounded-full border-2 border-white bg-primary shadow-[0_0_0_4px_rgb(139_124_255/0.2)] outline-none focus-visible:shadow-[0_0_0_6px_rgb(139_124_255/0.35)] active:cursor-grabbing" />
      ))}
    </S.Root>
  );
}
