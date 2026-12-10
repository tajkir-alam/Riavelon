"use client";

import { useState } from "react";
import { AXIS_TEXT, ChartTooltip, GRID, niceTicks, rightRoundedRect, shortDate, topRoundedRect, TooltipRow, useElementWidth } from "./chart-kit";

export type ColumnSeries = { key: string; label: string; color: string; values: number[] };

const MARGIN = { top: 18, right: 8, bottom: 24, left: 40 };
const SEGMENT_GAP = 2;
const RADIUS = 4;

/** Daily columns, stacked when there are several series. One axis, one baseline. */
export function DailyColumns({ days, series, format, height = 232, ariaLabel }: { days: string[]; series: ColumnSeries[]; format: (v: number) => string; height?: number; ariaLabel: string }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const totals = days.map((_, i) => series.reduce((s, x) => s + x.values[i], 0));
  const ticks = niceTicks(Math.max(...totals, 0));
  const max = ticks[ticks.length - 1];
  const plotW = Math.max(0, width - MARGIN.left - MARGIN.right);
  const plotH = height - MARGIN.top - MARGIN.bottom;
  const band = days.length ? plotW / days.length : 0;
  const barW = Math.max(2, Math.min(24, band * 0.62));
  const y = (v: number) => MARGIN.top + plotH - (v / max) * plotH;
  const labelEvery = Math.max(1, Math.ceil(days.length / Math.max(2, Math.floor(plotW / 64))));
  const peak = totals.reduce((best, t, i) => (t > totals[best] ? i : best), 0);

  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={ariaLabel} onMouseLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={MARGIN.left} x2={width - MARGIN.right} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} shapeRendering="crispEdges" />
              <text x={MARGIN.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={10.5} fill={AXIS_TEXT} className="font-mono">
                {format(t)}
              </text>
            </g>
          ))}

          {days.map((day, i) => {
            const x0 = MARGIN.left + i * band;
            const cx = x0 + (band - barW) / 2;
            const topIndex = series.map((s) => s.values[i] > 0).lastIndexOf(true);
            let base = 0;
            return (
              <g key={day}>
                {hover === i && <rect x={x0} y={MARGIN.top} width={band} height={plotH} fill="rgb(255 255 255 / 0.04)" />}
                {series.map((s, si) => {
                  const v = s.values[i];
                  if (v <= 0) return null;
                  const yTop = y(base + v);
                  const yBottom = y(base);
                  base += v;
                  const h = Math.max(1, yBottom - yTop - (si > 0 && base - v > 0 ? SEGMENT_GAP : 0));
                  return si === topIndex ? (
                    <path key={s.key} d={topRoundedRect(cx, yTop, barW, h, RADIUS)} fill={s.color} />
                  ) : (
                    <rect key={s.key} x={cx} y={yTop} width={barW} height={h} fill={s.color} />
                  );
                })}
                {i === peak && totals[i] > 0 && (
                  <text x={cx + barW / 2} y={y(totals[i]) - 6} textAnchor="middle" fontSize={10.5} fill="var(--fg-muted)" className="font-mono">
                    {format(totals[i])}
                  </text>
                )}
                {i % labelEvery === 0 && (
                  <text x={x0 + band / 2} y={height - 6} textAnchor="middle" fontSize={10.5} fill={AXIS_TEXT}>
                    {shortDate(day)}
                  </text>
                )}
                <rect x={x0} y={MARGIN.top} width={band} height={plotH} fill="transparent" onMouseEnter={() => setHover(i)}>
                  <title>{`${shortDate(day)}: ${format(totals[i])}`}</title>
                </rect>
              </g>
            );
          })}
          <line x1={MARGIN.left} x2={width - MARGIN.right} y1={y(0)} y2={y(0)} stroke="rgb(255 255 255 / 0.16)" strokeWidth={1} shapeRendering="crispEdges" />
        </svg>
      )}
      {hover !== null && width > 0 && (
        <ChartTooltip x={MARGIN.left + hover * band + band / 2} y={y(totals[hover])} containerWidth={width}>
          <div className="mb-1 font-medium text-fg">{shortDate(days[hover])}</div>
          {series.length > 1 ? (
            <>
              {series.map((s) => (
                <TooltipRow key={s.key} color={s.color} label={s.label} value={format(s.values[hover])} />
              ))}
              <div className="mt-1 border-t border-white/10 pt-1">
                <TooltipRow label="Total" value={format(totals[hover])} />
              </div>
            </>
          ) : (
            <TooltipRow color={series[0]?.color} label={series[0]?.label ?? ""} value={format(totals[hover])} />
          )}
        </ChartTooltip>
      )}
    </div>
  );
}

export type BarRow = { key: string; label: string; value: number; color: string; note?: string };

/** Horizontal bars from one baseline, value at the tip. */
export function HorizontalBars({ rows, format, ariaLabel, labelWidth = 132 }: { rows: BarRow[]; format: (v: number) => string; ariaLabel: string; labelWidth?: number }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const rowH = 34;
  const barH = 18;
  const valueRoom = 56;
  const height = rows.length * rowH;
  const max = Math.max(...rows.map((r) => r.value), 0) || 1;
  const plotW = Math.max(0, width - labelWidth - valueRoom);

  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={ariaLabel} onMouseLeave={() => setHover(null)}>
          <line x1={labelWidth} x2={labelWidth} y1={0} y2={height} stroke="rgb(255 255 255 / 0.16)" strokeWidth={1} shapeRendering="crispEdges" />
          {rows.map((row, i) => {
            const yTop = i * rowH + (rowH - barH) / 2;
            const w = row.value > 0 ? Math.max(3, (row.value / max) * plotW) : 0;
            return (
              <g key={row.key} onMouseEnter={() => setHover(i)}>
                {hover === i && <rect x={0} y={i * rowH} width={width} height={rowH} rx={8} fill="rgb(255 255 255 / 0.04)" />}
                <text x={labelWidth - 10} y={i * rowH + rowH / 2} dy="0.32em" textAnchor="end" fontSize={12} fill="var(--fg-muted)">
                  {row.label}
                </text>
                {w > 0 && <path d={rightRoundedRect(labelWidth, yTop, w, barH, RADIUS)} fill={row.color} />}
                <text x={labelWidth + w + 8} y={i * rowH + rowH / 2} dy="0.32em" fontSize={11.5} fill="var(--fg)" className="font-mono">
                  {format(row.value)}
                </text>
                <rect x={0} y={i * rowH} width={width} height={rowH} fill="transparent">
                  <title>{`${row.label}: ${format(row.value)}${row.note ? ` · ${row.note}` : ""}`}</title>
                </rect>
              </g>
            );
          })}
        </svg>
      )}
      {hover !== null && rows[hover]?.note && width > 0 && (
        <ChartTooltip x={labelWidth + Math.max(3, (rows[hover].value / max) * plotW)} y={hover * rowH} containerWidth={width}>
          <TooltipRow color={rows[hover].color} label={rows[hover].label} value={format(rows[hover].value)} />
          <div className="mt-0.5 text-fg-subtle">{rows[hover].note}</div>
        </ChartTooltip>
      )}
    </div>
  );
}
