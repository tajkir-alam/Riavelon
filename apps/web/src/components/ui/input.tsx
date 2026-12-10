import { cn } from "@/lib/utils";

export const fieldClass =
  "w-full rounded-xl border border-border-strong bg-white/[0.03] px-3.5 text-sm text-fg placeholder:text-fg-subtle transition-colors outline-none hover:border-white/20 focus:border-primary/60 focus:bg-white/[0.05] focus:ring-4 focus:ring-primary/10 disabled:opacity-50";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(fieldClass, "h-10", className)} {...props} />;
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea className={cn(fieldClass, "min-h-24 resize-y py-2.5 leading-relaxed", className)} {...props} />;
}

export function Label({ className, ...props }: React.ComponentProps<"label">) {
  return <label className={cn("text-[13px] font-medium text-fg", className)} {...props} />;
}

export function Field({ label, hint, error, className, children }: { label?: React.ReactNode; hint?: React.ReactNode; error?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label && <Label>{label}</Label>}
      {children}
      {error ? <p className="text-xs text-danger">{error}</p> : hint ? <p className="text-xs text-fg-subtle">{hint}</p> : null}
    </div>
  );
}
