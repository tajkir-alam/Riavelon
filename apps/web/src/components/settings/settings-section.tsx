import { cn } from "@/lib/utils";

export function SettingsSection({ title, description, children, footer, tone, className }: { title: string; description?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode; tone?: "danger"; className?: string }) {
  return (
    <section className={cn("glass overflow-hidden rounded-[var(--radius-xl)]", tone === "danger" && "border-danger/30", className)}>
      <div className="grid grid-cols-1 gap-5 p-6 md:grid-cols-[15rem_minmax(0,1fr)] md:gap-8">
        <div>
          <h2 className={cn("text-[15px] font-semibold tracking-tight", tone === "danger" && "text-danger")}>{title}</h2>
          {description && <p className="mt-1 text-[13px] leading-relaxed text-fg-muted">{description}</p>}
        </div>
        <div className="min-w-0">{children}</div>
      </div>
      {footer && <div className="flex items-center justify-end gap-2 border-t border-border bg-white/[0.015] px-6 py-3">{footer}</div>}
    </section>
  );
}

export function ReadOnlyNotice({ children }: { children: React.ReactNode }) {
  return <div className="mb-6 rounded-xl border border-warning/30 bg-warning/[0.07] px-4 py-3 text-[13px] text-warning">{children}</div>;
}
