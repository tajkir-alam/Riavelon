"use client";

/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { ImagePlus, RefreshCw, Trash2 } from "lucide-react";
import { FONT_FAMILIES } from "@riavelon/core/design";
import type { BrandColors, BrandFonts } from "@riavelon/core/domain";
import { AssetPicker } from "@/components/assets/asset-picker";
import { Button, Field, Label } from "@/components/ui";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const COLOR_ROLES: { key: keyof BrandColors; label: string; hint: string }[] = [
  { key: "primary", label: "Primary", hint: "Main brand colour" },
  { key: "secondary", label: "Secondary", hint: "Supporting colour" },
  { key: "accent", label: "Accent", hint: "Highlights & calls to action" },
  { key: "dark", label: "Dark", hint: "Text & dark backgrounds" },
  { key: "light", label: "Light", hint: "Light backgrounds" },
];

const PALETTES: { name: string; colors: BrandColors }[] = [
  { name: "Aurora", colors: { primary: "#7C5CFF", secondary: "#22D3EE", accent: "#F472D0", dark: "#0B0B14", light: "#F8F8FC" } },
  { name: "Espresso", colors: { primary: "#6F4E37", secondary: "#C8A27A", accent: "#E9762B", dark: "#1F1611", light: "#FBF6EF" } },
  { name: "Botanical", colors: { primary: "#2F6B4F", secondary: "#A7C4A0", accent: "#F2B544", dark: "#14231B", light: "#F5F7F0" } },
  { name: "Ocean", colors: { primary: "#0E5AA7", secondary: "#5BC0EB", accent: "#FF7F50", dark: "#0A1A2B", light: "#F2F8FC" } },
  { name: "Blush", colors: { primary: "#D9668A", secondary: "#F7C5CC", accent: "#7A4EAB", dark: "#2A1820", light: "#FFF7F8" } },
  { name: "Mono", colors: { primary: "#111111", secondary: "#6B6B6B", accent: "#FF4D00", dark: "#0A0A0A", light: "#FAFAFA" } },
  { name: "Citrus", colors: { primary: "#FF8A00", secondary: "#FFD166", accent: "#06D6A0", dark: "#1D1A16", light: "#FFFBF2" } },
  { name: "Luxe", colors: { primary: "#1C1C3A", secondary: "#C9A227", accent: "#8E7DBE", dark: "#0D0D1A", light: "#F7F4EC" } },
];

const isHex = (v: string) => /^#[0-9a-fA-F]{6}$/.test(v);

function ColorInput({ value, onChange, label, hint }: { value: string; onChange: (v: string) => void; label: string; hint: string }) {
  const [draft, setDraft] = useState(value);
  const [synced, setSynced] = useState(value);
  if (value !== synced) {
    setSynced(value);
    setDraft(value);
  }
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-white/[0.02] p-2 pr-3">
      <label className="relative size-10 shrink-0 cursor-pointer overflow-hidden rounded-lg ring-1 ring-white/15" style={{ background: value }}>
        <input type="color" value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} className="absolute inset-0 cursor-pointer opacity-0" aria-label={`${label} colour`} />
      </label>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium">{label}</div>
        <div className="truncate text-[11px] text-fg-subtle">{hint}</div>
      </div>
      <input
        value={draft}
        onChange={(e) => {
          const v = e.target.value.trim();
          setDraft(v);
          const full = v.startsWith("#") ? v : `#${v}`;
          if (isHex(full)) onChange(full.toUpperCase());
        }}
        className="w-[5.5rem] rounded-lg border border-border bg-transparent px-2 py-1 font-mono text-xs uppercase outline-none focus:border-primary/60"
        maxLength={7}
      />
    </div>
  );
}

export function LookEditor({
  colors,
  fonts,
  logoAssetId,
  onChange,
}: {
  colors: BrandColors;
  fonts: BrandFonts;
  logoAssetId: string | null;
  onChange: (patch: { colors?: BrandColors; fonts?: BrandFonts; logoAssetId?: string | null }) => void;
}) {
  const [picking, setPicking] = useState(false);
  const fontOptions = FONT_FAMILIES.map((f) => ({ value: f, label: <span style={{ fontFamily: `'${f}'` }}>{f}</span> }));

  return (
    <div className="flex flex-col gap-7">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-[13rem_minmax(0,1fr)]">
        <div>
          <Label>Logo</Label>
          <div className="mt-2 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setPicking(true)}
              className="bg-checker group relative grid aspect-square w-full place-items-center overflow-hidden rounded-2xl border border-dashed border-border-strong transition hover:border-primary/50"
            >
              {logoAssetId ? (
                <img src={`/api/assets/${logoAssetId}`} alt="Logo" className="max-h-[80%] max-w-[80%] object-contain" />
              ) : (
                <span className="flex flex-col items-center gap-2 text-xs text-fg-muted">
                  <ImagePlus className="size-6 text-primary" />
                  Upload your logo
                </span>
              )}
            </button>
            {logoAssetId && (
              <div className="flex gap-2">
                <Button type="button" size="xs" variant="ghost" onClick={() => setPicking(true)}><RefreshCw /> Replace</Button>
                <Button type="button" size="xs" variant="ghost" onClick={() => onChange({ logoAssetId: null })}><Trash2 /> Remove</Button>
              </div>
            )}
            <p className="text-[11px] text-fg-subtle">A transparent PNG works best.</p>
          </div>
        </div>
        <div>
          <Label>Brand colours</Label>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {COLOR_ROLES.map((role) => (
              <ColorInput key={role.key} label={role.label} hint={role.hint} value={colors[role.key]} onChange={(v) => onChange({ colors: { ...colors, [role.key]: v } })} />
            ))}
          </div>
          <div className="mt-4">
            <span className="label-mono">Or start from a palette</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {PALETTES.map((p) => {
                const active = COLOR_ROLES.every((r) => p.colors[r.key].toLowerCase() === colors[r.key].toLowerCase());
                return (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => onChange({ colors: p.colors })}
                    className={cn("flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs transition", active ? "border-primary/60 bg-primary/10 text-fg" : "border-border text-fg-muted hover:border-border-strong hover:text-fg")}
                  >
                    <span className="flex -space-x-1">
                      {COLOR_ROLES.map((r) => <span key={r.key} className="size-3.5 rounded-full ring-2 ring-[#0b0c14]" style={{ background: p.colors[r.key] }} />)}
                    </span>
                    {p.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Heading font">
          <Select value={fonts.heading} onValueChange={(heading) => onChange({ fonts: { ...fonts, heading } })} options={fontOptions} />
        </Field>
        <Field label="Body font">
          <Select value={fonts.body} onValueChange={(body) => onChange({ fonts: { ...fonts, body } })} options={fontOptions} />
        </Field>
      </div>

      <AssetPicker open={picking} onOpenChange={setPicking} kinds={["image"]} title="Choose your logo" onSelect={([asset]) => asset && onChange({ logoAssetId: asset.id })} />
    </div>
  );
}

export function BrandKitPreview({ colors, fonts, logoAssetId, businessName, tagline, className }: { colors: BrandColors; fonts: BrandFonts; logoAssetId: string | null; businessName: string; tagline?: string; className?: string }) {
  return (
    <div className={cn("relative overflow-hidden rounded-2xl ring-1 ring-white/10", className)} style={{ background: colors.dark }}>
      <div className="absolute -top-16 -right-10 size-48 rounded-full opacity-70 blur-3xl" style={{ background: colors.primary }} />
      <div className="absolute -bottom-20 -left-10 size-44 rounded-full opacity-50 blur-3xl" style={{ background: colors.accent }} />
      <div className="relative flex min-h-56 flex-col justify-between p-6">
        <div className="flex items-center gap-3">
          {logoAssetId ? (
            <img src={`/api/assets/${logoAssetId}`} alt="" className="size-10 rounded-lg object-contain" />
          ) : (
            <span className="grid size-10 place-items-center rounded-lg text-lg font-bold" style={{ background: colors.primary, color: colors.light, fontFamily: `'${fonts.heading}'` }}>
              {(businessName.trim()[0] ?? "R").toUpperCase()}
            </span>
          )}
          <span className="text-sm font-semibold" style={{ color: colors.light, fontFamily: `'${fonts.heading}'` }}>{businessName || "Your business"}</span>
        </div>
        <div>
          <p className="text-[26px] leading-tight font-bold" style={{ color: colors.light, fontFamily: `'${fonts.heading}'` }}>
            {tagline || "Made for the people who notice the details."}
          </p>
          <p className="mt-2 text-sm opacity-80" style={{ color: colors.light, fontFamily: `'${fonts.body}'` }}>
            This is how your graphics will feel: your colours, your fonts, your logo.
          </p>
          <div className="mt-4 flex items-center gap-2">
            <span className="rounded-full px-3.5 py-1.5 text-xs font-semibold" style={{ background: colors.accent, color: colors.dark, fontFamily: `'${fonts.body}'` }}>Shop now</span>
            <span className="rounded-full border px-3.5 py-1.5 text-xs" style={{ borderColor: colors.secondary, color: colors.secondary, fontFamily: `'${fonts.body}'` }}>Learn more</span>
          </div>
        </div>
      </div>
    </div>
  );
}
