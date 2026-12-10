"use client";

import { useEffect, useRef, useState } from "react";
import { BarChart3, Table2 } from "lucide-react";
import { Card, SegmentedControl } from "@/components/ui";
import { cn } from "@/lib/utils";

/** Validated categorical slots (dark steps) — see the dataviz palette; order is fixed, never cycled. */
export const SERIES = {
  posts: "#338ced",
  designs: "#e76624",
  videos: "#00a888",
  documents: "#d28e05",
} as const;

/** Single-hue ordinal ramp (blue), deepest first; validated against the dark surface. */
export const ORDINAL_BLUE = ["#1757ac", "#2370cd", "#338ced", "#6aabf1"];

export const GRID = "rgb(255 255 255 / 0.08)";
export const AXIS_TEXT = "var(--fg-subtle)";

export function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Rounded upper bound and evenly spaced ticks starting at zero. */
export function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? raw;
  const ticks: number[] = [];
  for (let v = 0; v <= max + step * 0.999; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return ticks.length < 2 ? [0, step] : ticks;
}

export function compactNumber(n: number) {
  return new Intl.NumberFormat("en-US", { notation: n >= 10_000 ? "compact" : "standard", maximumFractionDigits: n < 10 && n % 1 ? 2 : 0 }).format(n);
}

export function shortDate(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Rect path with the top corners rounded (data end) and a square baseline. */
export function topRoundedRect(x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h);
  if (h <= 0 || w <= 0) return "";
  return `M${x},${y + h}V${y + radius}Q${x},${y} ${x + radius},${y}H${x + w - radius}Q${x + w},${y} ${x + w},${y + radius}V${y + h}Z`;
}

/** Rect path with the right corners rounded, for horizontal bars. */
export function rightRoundedRect(x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, h / 2, w);
  if (h <= 0 || w <= 0) return "";
  return `M${x},${y}H${x + w - radius}Q${x + w},${y} ${x + w},${y + radius}V${y + h - radius}Q${x + w},${y + h} ${x + w - radius},${y + h}H${x}Z`;
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5" aria-label="Legend">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5 text-xs text-fg-muted">
          <span className="size-2.5 rounded-[3px]" style={{ background: item.color }} aria-hidden />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

export function ChartTooltip({ x, y, containerWidth, children }: { x: number; y: number; containerWidth: number; children: React.ReactNode }) {
  const flip = x > containerWidth - 190;
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 min-w-[150px] rounded-xl border border-white/10 bg-[#14162a]/95 px-3 py-2 text-xs shadow-2xl backdrop-blur"
      style={{ left: flip ? undefined : x + 14, right: flip ? containerWidth - x + 14 : undefined, top: Math.max(0, y - 10) }}
    >
      {children}
    </div>
  );
}

export function TooltipRow({ color, label, value }: { color?: string; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2 py-0.5">
      {color && <span className="size-2 rounded-full" style={{ background: color }} aria-hidden />}
      <span className="text-fg-muted">{label}</span>
      <span className="ml-auto pl-4 font-mono font-medium text-fg">{value}</span>
    </div>
  );
}

export function ChartCard({
  title,
  description,
  legend,
  table,
  children,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  legend?: React.ReactNode;
  table: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");
  return (
    <Card className={cn("flex flex-col p-5", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold tracking-tight">{title}</h3>
          {description && <p className="mt-0.5 text-[13px] text-fg-muted">{description}</p>}
        </div>
        <SegmentedControl
          size="sm"
          value={view}
          onChange={setView}
          options={[
            { value: "chart", label: <span className="sr-only">Chart</span>, icon: <BarChart3 aria-label="Chart view" /> },
            { value: "table", label: <span className="sr-only">Table</span>, icon: <Table2 aria-label="Table view" /> },
          ]}
        />
      </div>
      {legend && view === "chart" && <div className="mt-3">{legend}</div>}
      <div className="mt-4 flex-1">{view === "chart" ? children : <div className="max-h-[320px] overflow-auto rounded-xl border border-border">{table}</div>}</div>
    </Card>
  );
}

export function DataTable({ columns, rows }: { columns: string[]; rows: (string | number)[][] }) {
  return (
    <table className="w-full text-left text-xs">
      <thead className="sticky top-0 bg-bg-elevated">
        <tr>
          {columns.map((c, i) => (
            <th key={c} scope="col" className={cn("px-3 py-2 font-medium text-fg-muted", i > 0 && "text-right")}>
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, r) => (
          <tr key={r} className="border-t border-border">
            {row.map((cell, i) => (
              <td key={i} className={cn("px-3 py-1.5", i > 0 ? "text-right font-mono" : "text-fg")}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
