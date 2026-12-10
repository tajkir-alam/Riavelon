import { cn } from "@/lib/utils";

export function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("shimmer rounded-xl", className)} {...props} />;
}

export function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return <kbd className={cn("inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-border-strong bg-white/[0.04] px-1.5 font-mono text-[10px] text-fg-muted", className)} {...props} />;
}

export function Separator({ className, vertical }: { className?: string; vertical?: boolean }) {
  return <div role="separator" className={cn(vertical ? "w-px self-stretch" : "h-px w-full", "bg-border", className)} />;
}

export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]", className)}>
      <div className="h-full rounded-full bg-aurora transition-[width] duration-500" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function EmptyState({ icon, title, description, action, className }: { icon?: React.ReactNode; title: string; description?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-[var(--radius-lg)] border border-dashed border-border-strong px-6 py-14 text-center", className)}>
      {icon && (
        <div className="relative mb-4">
          <div className="absolute inset-0 rounded-2xl bg-aurora opacity-30 blur-xl" />
          <div className="relative grid size-12 place-items-center rounded-2xl border border-white/10 bg-white/[0.04] text-fg [&_svg]:size-5">{icon}</div>
        </div>
      )}
      <p className="text-[15px] font-semibold">{title}</p>
      {description && <p className="mt-1.5 max-w-sm text-[13px] text-fg-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, description, eyebrow, actions, className }: { title: React.ReactNode; description?: React.ReactNode; eyebrow?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("mb-7 flex flex-wrap items-end justify-between gap-4", className)}>
      <div className="min-w-0">
        {eyebrow && <div className="label-mono mb-2">{eyebrow}</div>}
        <h1 className="text-[28px] leading-tight font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-fg-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, hint, icon, tone = "primary", className }: { label: string; value: React.ReactNode; hint?: React.ReactNode; icon?: React.ReactNode; tone?: "primary" | "accent" | "pink" | "success" | "warning"; className?: string }) {
  const toneClass = { primary: "text-primary", accent: "text-accent", pink: "text-pink", success: "text-success", warning: "text-warning" }[tone];
  return (
    <div className={cn("glass group relative overflow-hidden rounded-[var(--radius-lg)] p-5", className)}>
      <div className={cn("pointer-events-none absolute -top-10 -right-10 size-32 rounded-full opacity-20 blur-2xl transition-opacity group-hover:opacity-35", "bg-current", toneClass)} />
      <div className="flex items-center justify-between">
        <span className="label-mono">{label}</span>
        {icon && <span className={cn("[&_svg]:size-4", toneClass)}>{icon}</span>}
      </div>
      <div className="mt-3 font-mono text-[28px] leading-none font-semibold tracking-tight">{value}</div>
      {hint && <div className="mt-2 text-xs text-fg-muted">{hint}</div>}
    </div>
  );
}

export function SegmentedControl<T extends string>({ value, onChange, options, className, size = "md" }: { value: T; onChange: (value: T) => void; options: { value: T; label: React.ReactNode; icon?: React.ReactNode }[]; className?: string; size?: "sm" | "md" }) {
  return (
    <div className={cn("inline-flex items-center gap-0.5 rounded-xl border border-border bg-white/[0.025] p-0.5", className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-[10px] font-medium transition-all [&_svg]:size-3.5",
            size === "sm" ? "h-7 px-2.5 text-xs" : "h-8 px-3 text-[13px]",
            value === option.value ? "bg-white/[0.09] text-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]" : "text-fg-muted hover:text-fg",
          )}
        >
          {option.icon}
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function ColorDot({ color, className }: { color: string; className?: string }) {
  return <span className={cn("inline-block size-3 shrink-0 rounded-full ring-1 ring-white/20", className)} style={{ background: color }} />;
}
