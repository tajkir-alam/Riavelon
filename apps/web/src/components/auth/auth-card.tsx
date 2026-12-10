export function AuthHeading({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle?: React.ReactNode }) {
  return (
    <div className="mb-8">
      <p className="label-mono mb-3">{eyebrow}</p>
      <h2 className="text-3xl font-semibold tracking-tight">{title}</h2>
      {subtitle && <p className="mt-2 text-sm text-fg-muted">{subtitle}</p>}
    </div>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return <p className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-[13px] text-danger">{message}</p>;
}

export function FormNotice({ message }: { message?: string | null }) {
  if (!message) return null;
  return <p className="rounded-xl border border-success/30 bg-success/10 px-3 py-2 text-[13px] text-success">{message}</p>;
}
