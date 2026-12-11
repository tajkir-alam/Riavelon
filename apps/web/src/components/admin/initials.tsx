import { cn } from "@/lib/utils";

export function Initials({ name, className }: { name: string; className?: string }) {
  const initials = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  return (
    <span className={cn("grid size-9 shrink-0 place-items-center rounded-full bg-aurora-soft text-xs font-semibold ring-1 ring-white/10", className)}>
      {initials || "?"}
    </span>
  );
}
