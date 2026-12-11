"use client";

import { Check, Minus, Plus } from "lucide-react";
import { PLATFORM_IDS, PLATFORMS, type PlatformId } from "@riavelon/core/domain";
import { Field, Input, Textarea } from "@/components/ui";
import type { HandbookDraft } from "@/features/handbook/schema";
import { cn } from "@/lib/utils";
import { ChipsInput, ListEditor } from "./chips-input";

type Props = { value: HandbookDraft; onChange: (patch: Partial<HandbookDraft>) => void };

export function BusinessFields({ value, onChange }: Props) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Field label="Business name">
        <Input value={value.businessName} onChange={(e) => onChange({ businessName: e.target.value })} placeholder="Bloom Coffee Co." maxLength={120} />
      </Field>
      <Field label="Industry">
        <Input value={value.industry} onChange={(e) => onChange({ industry: e.target.value })} placeholder="Specialty coffee shop" maxLength={120} />
      </Field>
      <Field label="Tagline" className="sm:col-span-2">
        <Input value={value.tagline} onChange={(e) => onChange({ tagline: e.target.value })} placeholder="Slow coffee for fast mornings" maxLength={200} />
      </Field>
      <Field label="What does the business do?" hint="A few sentences, as you'd explain it to a new hire." className="sm:col-span-2">
        <Textarea value={value.description} onChange={(e) => onChange({ description: e.target.value })} placeholder="We're a neighbourhood café roasting our own beans since 2019…" rows={4} maxLength={3000} />
      </Field>
      <Field label="Products & services" hint="What you sell, key prices or ranges, bestsellers." className="sm:col-span-2">
        <Textarea value={value.offerings} onChange={(e) => onChange({ offerings: e.target.value })} placeholder="Single-origin pour-overs, oat flat whites, sourdough pastries, beans to take home (from $14)…" rows={3} maxLength={3000} />
      </Field>
      <Field label="Website">
        <Input value={value.website} onChange={(e) => onChange({ website: e.target.value })} placeholder="https://bloom.coffee" maxLength={300} inputMode="url" />
      </Field>
      <Field label="Location">
        <Input value={value.location} onChange={(e) => onChange({ location: e.target.value })} placeholder="Lisbon, Portugal · or online only" maxLength={200} />
      </Field>
    </div>
  );
}

export function AudienceFields({ value, onChange }: Props) {
  return (
    <div className="grid gap-4">
      <Field label="Who are your customers?" hint="Age, lifestyle, where they hang out online, why they choose you.">
        <Textarea value={value.audience} onChange={(e) => onChange({ audience: e.target.value })} placeholder="Remote workers and students aged 22–40 living nearby, who care about quality and a calm place to work…" rows={4} maxLength={2000} />
      </Field>
      <Field label="What do they want or struggle with?" hint="Their problems, desires and objections. Riavelon writes to these.">
        <Textarea value={value.audiencePains} onChange={(e) => onChange({ audiencePains: e.target.value })} placeholder="Want a reliable spot with good wifi; tired of burnt chain coffee; unsure specialty coffee is worth the price…" rows={4} maxLength={2000} />
      </Field>
      <Field label="Competitors or brands you admire" hint="Riavelon studies what works for them, and what to avoid.">
        <Textarea value={value.competitors} onChange={(e) => onChange({ competitors: e.target.value })} placeholder="@fabricacoffee (love their photography), the Starbucks down the street…" rows={3} maxLength={1500} />
      </Field>
    </div>
  );
}

const GOALS = ["Grow followers", "Build brand awareness", "Drive website traffic", "Get more bookings", "Sell products online", "Bring people to the shop", "Launch new products", "Build a community", "Recruit talent"];
const PILLARS = ["Behind the scenes", "Product highlights", "Tips & how-tos", "Customer stories", "Team & culture", "Offers & promotions", "Events", "Industry news", "Fun & trends"];
const LANGUAGES = ["English", "Spanish", "French", "German", "Portuguese", "Italian", "Dutch", "Hindi", "Bengali", "Arabic", "Japanese", "Indonesian", "Turkish", "Polish"];

export function PlatformPicker({ value, onChange }: { value: PlatformId[]; onChange: (value: PlatformId[]) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {PLATFORM_IDS.map((id) => {
        const p = PLATFORMS[id];
        const active = value.includes(id);
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(active ? value.filter((v) => v !== id) : [...value, id])}
            aria-pressed={active}
            className={cn(
              "relative flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-[13px] transition",
              active ? "border-transparent bg-white/[0.07] text-fg ring-1 ring-white/20" : "border-border text-fg-muted hover:border-border-strong hover:text-fg",
            )}
          >
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: p.color, boxShadow: active ? `0 0 12px ${p.color}` : undefined }} />
            {p.label}
            {active && <Check className="ml-auto size-3.5 text-primary" />}
          </button>
        );
      })}
    </div>
  );
}

function Stepper({ value, onChange, min = 0, max = 50 }: { value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  return (
    <div className="inline-flex items-center rounded-xl border border-border-strong bg-white/[0.03]">
      <button type="button" aria-label="Fewer" onClick={() => onChange(Math.max(min, value - 1))} className="grid size-10 place-items-center text-fg-muted hover:text-fg"><Minus className="size-4" /></button>
      <span className="w-10 text-center font-mono text-lg font-semibold">{value}</span>
      <button type="button" aria-label="More" onClick={() => onChange(Math.min(max, value + 1))} className="grid size-10 place-items-center text-fg-muted hover:text-fg"><Plus className="size-4" /></button>
    </div>
  );
}

export function GoalsFields({ value, onChange }: Props) {
  return (
    <div className="flex flex-col gap-6">
      <Field label="Goals" hint="What should social media do for the business?">
        <ChipsInput value={value.goals} onChange={(goals) => onChange({ goals })} suggestions={GOALS} max={12} placeholder="Add a goal" />
      </Field>
      <Field label="Content pillars" hint="The recurring themes Riavelon rotates through.">
        <ChipsInput value={value.contentPillars} onChange={(contentPillars) => onChange({ contentPillars })} suggestions={PILLARS} max={12} placeholder="Add a pillar" />
      </Field>
      <Field label="Platforms you post on">
        <PlatformPicker value={value.platforms} onChange={(platforms) => onChange({ platforms })} />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[auto_minmax(0,1fr)_14rem]">
        <Field label="Posts per week">
          <Stepper value={value.postsPerWeek} onChange={(postsPerWeek) => onChange({ postsPerWeek })} />
        </Field>
        <Field label="Brand hashtags">
          <ChipsInput value={value.hashtags} onChange={(hashtags) => onChange({ hashtags })} prefix="#" max={30} placeholder="bloomcoffee" />
        </Field>
        <Field label="Language">
          <Input value={value.language} onChange={(e) => onChange({ language: e.target.value })} list="riavelon-languages" maxLength={60} />
          <datalist id="riavelon-languages">{LANGUAGES.map((l) => <option key={l} value={l} />)}</datalist>
        </Field>
      </div>
    </div>
  );
}

export function RulesFields({ value, onChange }: Props) {
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      <Field label="Always" hint="Things Riavelon should always do.">
        <ListEditor value={value.doRules} onChange={(doRules) => onChange({ doRules })} placeholder="Mention free delivery over $40" tone="success" max={30} />
      </Field>
      <Field label="Never" hint="Hard lines Riavelon must not cross.">
        <ListEditor value={value.dontRules} onChange={(dontRules) => onChange({ dontRules })} placeholder="Never discount below 20%" tone="danger" max={30} />
      </Field>
    </div>
  );
}
