import { PLATFORMS, type PlatformId } from "@riavelon/core/domain";
import { cn } from "@/lib/utils";

const MONOGRAM: Record<PlatformId, string> = {
  instagram: "IG",
  facebook: "FB",
  x: "X",
  linkedin: "in",
  tiktok: "TT",
  threads: "Th",
  bluesky: "BS",
  mastodon: "M",
  telegram: "TG",
  discord: "DC",
};

/** Light platform colours need dark text on the glyph. */
const LIGHT = new Set<PlatformId>(["x", "threads", "tiktok"]);

export function PlatformGlyph({ platform, size = 22, className }: { platform: PlatformId; size?: number; className?: string }) {
  const info = PLATFORMS[platform];
  return (
    <span
      title={info.label}
      className={cn("inline-grid shrink-0 place-items-center rounded-[28%] font-mono font-bold tracking-tight ring-1 ring-white/15", LIGHT.has(platform) ? "text-black" : "text-white", className)}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(8, Math.round(size * 0.4)),
        background: `linear-gradient(140deg, ${info.color}, color-mix(in oklab, ${info.color} 62%, black))`,
        boxShadow: `0 4px 14px -6px ${info.color}`,
      }}
    >
      {MONOGRAM[platform]}
    </span>
  );
}

export function PlatformStack({ platforms, size = 20, max = 5, className }: { platforms: PlatformId[]; size?: number; max?: number; className?: string }) {
  const shown = platforms.slice(0, max);
  return (
    <span className={cn("inline-flex items-center", className)}>
      {shown.map((p, i) => (
        <span key={p} className="rounded-[30%] ring-2 ring-bg" style={{ marginLeft: i ? -size * 0.28 : 0, zIndex: shown.length - i }}>
          <PlatformGlyph platform={p} size={size} />
        </span>
      ))}
      {platforms.length > max && <span className="ml-1.5 font-mono text-[10px] text-fg-subtle">+{platforms.length - max}</span>}
    </span>
  );
}

export function PlatformToggle({ platform, active, connected, onClick }: { platform: PlatformId; active: boolean; connected: boolean; onClick: () => void }) {
  const info = PLATFORMS[platform];
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "group relative flex items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-all",
        active ? "border-white/20 bg-white/[0.07] shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]" : "border-border bg-white/[0.015] opacity-70 hover:opacity-100",
      )}
      style={active ? { boxShadow: `0 0 0 1px color-mix(in oklab, ${info.color} 45%, transparent), 0 10px 30px -18px ${info.color}` } : undefined}
    >
      <PlatformGlyph platform={platform} size={24} />
      <span className="min-w-0">
        <span className="block truncate text-[13px] font-medium">{info.label}</span>
        <span className={cn("block truncate text-[10.5px]", connected ? "text-success" : "text-fg-subtle")}>{connected ? "Connected" : "No channel yet"}</span>
      </span>
      <span className={cn("ml-auto hidden size-4 shrink-0 rounded-full border transition-all sm:block", active ? "border-transparent bg-aurora" : "border-border-strong")} />
    </button>
  );
}
