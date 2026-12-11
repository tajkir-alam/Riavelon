import Link from "next/link";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Button, Input } from "@/components/ui";
import { cn } from "@/lib/utils";

type Params = Record<string, string | undefined>;

const hrefWith = (path: string, params: Params) => {
  const search = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1])));
  const query = search.toString();
  return query ? `${path}?${query}` : path;
};

/** Search box and filter pills. Plain GET form, so it works before JavaScript loads. */
export function ListToolbar({ path, q, placeholder, filters, filter }: { path: string; q: string; placeholder: string; filters?: { value: string; label: string; count?: number }[]; filter?: string }) {
  return (
    <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
      <form action={path} className="relative w-full lg:max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle" />
        <Input name="q" type="search" defaultValue={q} placeholder={placeholder} className="pl-9" aria-label={placeholder} />
        {filter && filter !== "all" && <input type="hidden" name="filter" value={filter} />}
      </form>
      {filters && (
        <div className="flex gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          {filters.map((f) => (
            <Link
              key={f.value}
              href={hrefWith(path, { q: q || undefined, filter: f.value === "all" ? undefined : f.value })}
              aria-current={filter === f.value ? "true" : undefined}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1 text-[13px] transition-colors",
                filter === f.value ? "border-primary/40 bg-primary/12 text-fg" : "border-border text-fg-muted hover:border-border-strong hover:text-fg",
              )}
            >
              {f.label}
              {f.count !== undefined && <span className="ml-1.5 font-mono text-xs text-fg-subtle">{f.count}</span>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function Pagination({ path, page, pageSize, total, params }: { path: string; page: number; pageSize: number; total: number; params: Params }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const to = (p: number) => hrefWith(path, { ...params, page: p > 1 ? String(p) : undefined });
  return (
    <div className="mt-5 flex items-center justify-between gap-3 text-[13px] text-fg-muted">
      <span>
        Page {page} of {pages} · {total.toLocaleString()} total
      </span>
      <div className="flex gap-2">
        <Button asChild={page > 1} variant="secondary" size="sm" disabled={page <= 1}>
          {page > 1 ? <Link href={to(page - 1)}><ChevronLeft /> Previous</Link> : <span><ChevronLeft /> Previous</span>}
        </Button>
        <Button asChild={page < pages} variant="secondary" size="sm" disabled={page >= pages}>
          {page < pages ? <Link href={to(page + 1)}>Next <ChevronRight /></Link> : <span>Next <ChevronRight /></span>}
        </Button>
      </div>
    </div>
  );
}

export const pageParam = (value?: string) => Math.max(1, Number.parseInt(value ?? "1", 10) || 1);
