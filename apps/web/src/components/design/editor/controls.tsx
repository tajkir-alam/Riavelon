"use client";

import { useState } from "react";
import { useOnChange } from "@/lib/use-on-change";
import { Plus, X } from "lucide-react";
import { COLOR_TOKENS, hexToRgba, resolveColor, type ColorToken, type Fill, type Gradient } from "@riavelon/core/design";
import type { BrandKit } from "@riavelon/core/domain";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { Tooltip } from "@/components/ui/tooltip";
import { SegmentedControl } from "@/components/ui";
import { cn } from "@/lib/utils";

const TOKEN_LABEL: Record<ColorToken, string> = { $primary: "Primary", $secondary: "Secondary", $accent: "Accent", $dark: "Dark", $light: "Light" };
const BASICS = ["#FFFFFF", "#F4F4F5", "#A1A1AA", "#52525B", "#18181B", "#000000", "#EF4444", "#F59E0B", "#FFD166", "#10B981", "#3B82F6", "#8B5CF6"];

export function Section({ title, action, children, className }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("border-b border-border px-4 py-4 last:border-b-0", className)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="label-mono">{title}</h3>
        {action}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

export function Row({ label, children, className }: { label?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      {label && <span className="w-[72px] shrink-0 text-xs text-fg-muted">{label}</span>}
      <div className="flex min-w-0 flex-1 items-center gap-2">{children}</div>
    </div>
  );
}

export function NumberInput({ value, onChange, label, step = 1, min, max, suffix, className }: {
  value: number;
  onChange: (value: number) => void;
  label?: string;
  step?: number;
  min?: number;
  max?: number;
  suffix?: string;
  className?: string;
}) {
  const [draft, setDraft] = useState(String(round(value)));
  useOnChange(value, (v) => setDraft(String(round(v))));
  const commit = (raw: string) => {
    const n = Number(raw);
    if (raw.trim() === "" || Number.isNaN(n)) return setDraft(String(round(value)));
    onChange(clampTo(n, min, max));
  };
  return (
    <label className={cn("flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-border bg-white/[0.03] px-2 text-xs transition-colors focus-within:border-primary/60 hover:border-border-strong", className)}>
      {label && <span className="shrink-0 font-mono text-[10px] text-fg-subtle uppercase">{label}</span>}
      <input
        type="number"
        inputMode="decimal"
        step={step}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          if (e.target.value !== "" && !Number.isNaN(Number(e.target.value))) onChange(clampTo(Number(e.target.value), min, max));
        }}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && commit((e.target as HTMLInputElement).value)}
        className="w-full min-w-0 bg-transparent text-fg tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      {suffix && <span className="shrink-0 text-[10px] text-fg-subtle">{suffix}</span>}
    </label>
  );
}

const round = (n: number) => Math.round(n * 100) / 100;
const clampTo = (n: number, min?: number, max?: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));

export function SliderRow({ label, value, onChange, min, max, step = 1, format }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; format?: (v: number) => string }) {
  return (
    <Row label={label}>
      <Slider value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)} className="flex-1" />
      <span className="w-10 shrink-0 text-right font-mono text-[11px] text-fg-muted tabular-nums">{format ? format(value) : round(value)}</span>
    </Row>
  );
}

type ParsedColor = { base: string; alpha: number };

export function parseColor(value: string): ParsedColor {
  const token = value.match(/^(\$(?:primary|secondary|accent|dark|light))(?:@(\d*\.?\d+))?$/);
  if (token) return { base: token[1], alpha: token[2] ? Number(token[2]) : 1 };
  if (value === "transparent") return { base: "#000000", alpha: 0 };
  const rgba = value.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*(\d*\.?\d+))?\)$/);
  if (rgba) {
    const hex = `#${[rgba[1], rgba[2], rgba[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
    return { base: hex, alpha: rgba[4] ? Number(rgba[4]) : 1 };
  }
  return { base: value, alpha: 1 };
}

export function formatColor({ base, alpha }: ParsedColor) {
  const a = Math.round(alpha * 100) / 100;
  if (a >= 1) return base;
  if (base.startsWith("$")) return `${base}@${a}`;
  if (a <= 0) return "transparent";
  return hexToRgba(base, a);
}

export function colorLabel(value: string) {
  const { base, alpha } = parseColor(value);
  if (value === "transparent") return "None";
  const name = base.startsWith("$") ? TOKEN_LABEL[base as ColorToken] : base.toUpperCase();
  return alpha < 1 ? `${name} · ${Math.round(alpha * 100)}%` : name;
}

export function Swatch({ color, className }: { color: string; className?: string }) {
  return (
    <span className={cn("bg-checker relative inline-block size-5 shrink-0 overflow-hidden rounded-md ring-1 ring-white/15", className)}>
      <span className="absolute inset-0" style={{ background: color }} />
    </span>
  );
}

export function ColorInput({ value, onChange, kit, className }: { value: string; onChange: (value: string) => void; kit: BrandKit; className?: string }) {
  const parsed = parseColor(value);
  const resolvedBase = resolveColor(parsed.base, kit.colors);
  const [hex, setHex] = useState(resolvedBase);
  useOnChange(resolvedBase, setHex);
  const pick = (base: string) => onChange(formatColor({ base, alpha: parsed.alpha === 0 ? 1 : parsed.alpha }));

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className={cn("flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg border border-border bg-white/[0.03] px-1.5 text-left text-xs transition-colors hover:border-border-strong", className)}>
          <Swatch color={resolveColor(value, kit.colors)} />
          <span className="truncate text-fg">{colorLabel(value)}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 space-y-3" align="end">
        <div>
          <div className="label-mono mb-2">Brand</div>
          <div className="flex gap-1.5">
            {COLOR_TOKENS.map((token) => (
              <Tooltip key={token} content={TOKEN_LABEL[token]}>
                <button type="button" onClick={() => pick(token)} className={cn("rounded-lg p-0.5 ring-2 ring-transparent transition", parsed.base === token && "ring-primary")}>
                  <Swatch color={kit.colors[token.slice(1) as keyof BrandKit["colors"]]} className="size-8 rounded-md" />
                </button>
              </Tooltip>
            ))}
          </div>
        </div>
        <div>
          <div className="label-mono mb-2">Palette</div>
          <div className="grid grid-cols-6 gap-1.5">
            {BASICS.map((c) => (
              <button key={c} type="button" onClick={() => pick(c)} className={cn("rounded-md p-0.5 ring-2 ring-transparent", parsed.base.toUpperCase() === c && "ring-primary")}>
                <Swatch color={c} className="size-7" />
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label className="relative size-8 shrink-0 cursor-pointer overflow-hidden rounded-lg ring-1 ring-white/15">
            <span className="absolute inset-0" style={{ background: resolvedBase }} />
            <input type="color" value={/^#[0-9a-f]{6}$/i.test(resolvedBase) ? resolvedBase : "#000000"} onChange={(e) => pick(e.target.value.toUpperCase())} className="absolute inset-0 cursor-pointer opacity-0" />
          </label>
          <input
            value={hex}
            onChange={(e) => setHex(e.target.value)}
            onBlur={() => /^#[0-9a-f]{6}$/i.test(hex) && pick(hex.toUpperCase())}
            onKeyDown={(e) => e.key === "Enter" && /^#[0-9a-f]{6}$/i.test(hex) && pick(hex.toUpperCase())}
            className="h-8 w-full rounded-lg border border-border bg-white/[0.03] px-2 font-mono text-xs uppercase outline-none focus:border-primary/60"
          />
        </div>
        <SliderRow label="Opacity" value={Math.round(parsed.alpha * 100)} min={0} max={100} onChange={(v) => onChange(formatColor({ base: parsed.base, alpha: v / 100 }))} format={(v) => `${v}%`} />
      </PopoverContent>
    </Popover>
  );
}

const GRADIENT_PRESETS: string[][] = [
  ["$primary", "$accent"],
  ["$primary", "$secondary"],
  ["$accent", "$secondary"],
  ["$primary", "$accent", "$secondary"],
  ["$dark", "$primary"],
  ["$dark@0", "$dark@0.9"],
];

function toGradient(colors: string[], type: Gradient["type"] = "linear", angle = 135): Gradient {
  return { type, angle, stops: colors.map((color, i) => ({ offset: i / (colors.length - 1), color })) };
}

export function fillPreview(fill: Fill, kit: BrandKit) {
  if (typeof fill === "string") return resolveColor(fill, kit.colors);
  const stops = fill.stops.map((s) => `${resolveColor(s.color, kit.colors)} ${Math.round(s.offset * 100)}%`).join(", ");
  return fill.type === "radial" ? `radial-gradient(circle, ${stops})` : `linear-gradient(${fill.angle + 90}deg, ${stops})`;
}

export function FillInput({ value, onChange, kit }: { value: Fill; onChange: (fill: Fill, key?: string) => void; kit: BrandKit }) {
  const mode = typeof value === "string" ? "solid" : value.type;
  const setMode = (next: string) => {
    if (next === mode) return;
    if (next === "solid") onChange(typeof value === "string" ? value : value.stops[0]?.color ?? "$primary");
    else onChange(typeof value === "string" ? toGradient([value, "$accent"], next as Gradient["type"]) : { ...value, type: next as Gradient["type"] });
  };
  return (
    <div className="space-y-3">
      <SegmentedControl size="sm" value={mode} onChange={setMode} options={[{ value: "solid", label: "Solid" }, { value: "linear", label: "Linear" }, { value: "radial", label: "Radial" }]} className="w-full [&>button]:flex-1 [&>button]:justify-center" />
      {typeof value === "string" ? (
        <ColorInput value={value} onChange={(v) => onChange(v, "fill")} kit={kit} className="w-full" />
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {GRADIENT_PRESETS.map((colors) => (
              <button
                key={colors.join()}
                type="button"
                onClick={() => onChange(toGradient(colors, value.type, value.angle))}
                className="bg-checker size-7 overflow-hidden rounded-md ring-1 ring-white/15 transition hover:ring-primary"
              >
                <span className="block size-full" style={{ background: fillPreview(toGradient(colors), kit) }} />
              </button>
            ))}
          </div>
          {value.type === "linear" && <SliderRow label="Angle" value={value.angle} min={0} max={360} onChange={(angle) => onChange({ ...value, angle }, "angle")} format={(v) => `${v}°`} />}
          <div className="space-y-2">
            {value.stops.map((stop, i) => (
              <div key={i} className="flex items-center gap-2">
                <ColorInput value={stop.color} kit={kit} onChange={(color) => onChange({ ...value, stops: value.stops.map((s, j) => (j === i ? { ...s, color } : s)) }, `stop-${i}`)} />
                <NumberInput className="w-16 flex-none" value={Math.round(stop.offset * 100)} min={0} max={100} suffix="%" onChange={(v) => onChange({ ...value, stops: value.stops.map((s, j) => (j === i ? { ...s, offset: v / 100 } : s)) }, `offset-${i}`)} />
                <button type="button" disabled={value.stops.length <= 2} onClick={() => onChange({ ...value, stops: value.stops.filter((_, j) => j !== i) })} className="rounded-md p-1 text-fg-subtle hover:text-fg disabled:opacity-30">
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
            {value.stops.length < 5 && (
              <button type="button" onClick={() => onChange({ ...value, stops: [...value.stops, { offset: 1, color: "$light" }] })} className="flex items-center gap-1 text-xs text-fg-muted hover:text-fg">
                <Plus className="size-3.5" /> Add color stop
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function IconToggle({ active, onClick, label, children, disabled }: { active?: boolean; onClick: () => void; label: string; children: React.ReactNode; disabled?: boolean }) {
  return (
    <Tooltip content={label}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={active}
        disabled={disabled}
        onClick={onClick}
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-lg border border-transparent text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg disabled:opacity-35 [&_svg]:size-4",
          active && "border-primary/40 bg-primary/15 text-fg",
        )}
      >
        {children}
      </button>
    </Tooltip>
  );
}
