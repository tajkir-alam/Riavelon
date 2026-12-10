import { cn } from "@/lib/utils";

export type OrbState = "idle" | "thinking" | "working" | "offline";

export function RiavelonOrb({ size = 40, state = "idle", hue = 262, className }: { size?: number; state?: OrbState; hue?: number; className?: string }) {
  const speed = state === "thinking" ? "2.2s" : state === "working" ? "4s" : "14s";
  const c1 = `hsl(${hue} 95% 68%)`;
  const c2 = `hsl(${(hue + 60) % 360} 90% 70%)`;
  const c3 = `hsl(${(hue + 150) % 360} 90% 60%)`;
  return (
    <div className={cn("relative shrink-0", state === "offline" && "grayscale", className)} style={{ width: size, height: size }} aria-hidden>
      <div
        className={cn("absolute inset-[-35%] rounded-full blur-xl", state === "idle" ? "opacity-40" : "animate-pulse-soft opacity-70")}
        style={{ background: `radial-gradient(circle, ${c1} 0%, transparent 65%)` }}
      />
      <div
        className="absolute inset-0 rounded-full"
        style={{ background: `conic-gradient(from 0deg, ${c1}, ${c2}, ${c3}, ${c1})`, animation: `spin ${speed} linear infinite` }}
      />
      <div className="absolute inset-[8%] rounded-full blur-[2px]" style={{ background: `radial-gradient(circle at 35% 30%, rgb(255 255 255 / 0.85) 0%, rgb(255 255 255 / 0.15) 22%, transparent 55%), radial-gradient(circle at 70% 75%, ${c3} 0%, transparent 60%)` }} />
      <div className="absolute inset-0 rounded-full shadow-[inset_0_-6px_14px_rgb(0_0_0/0.35),inset_0_2px_6px_rgb(255_255_255/0.4)]" />
      {state === "working" && (
        <div className="absolute inset-[-22%] animate-spin-slow">
          <span className="absolute top-0 left-1/2 size-[12%] min-h-1 min-w-1 -translate-x-1/2 rounded-full bg-white shadow-[0_0_8px_white]" />
        </div>
      )}
    </div>
  );
}
