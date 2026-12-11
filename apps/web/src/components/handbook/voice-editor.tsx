"use client";

import { AnimatePresence, motion } from "motion/react";
import type { BrandVoice } from "@riavelon/core/domain";
import { RiavelonOrb } from "@/components/riavelon/orb";
import { Field, SegmentedControl, Textarea } from "@/components/ui";
import { Slider } from "@/components/ui/slider";
import { ChipsInput } from "./chips-input";

const DIALS: { key: "formality" | "playfulness" | "boldness" | "expertise"; low: string; high: string }[] = [
  { key: "formality", low: "Casual", high: "Formal" },
  { key: "playfulness", low: "Serious", high: "Playful" },
  { key: "boldness", low: "Understated", high: "Bold" },
  { key: "expertise", low: "Plain-spoken", high: "Expert" },
];

const PERSONALITY = ["Friendly", "Warm", "Witty", "Premium", "Bold", "Calm", "Inspiring", "Down-to-earth", "Expert", "Rebellious", "Caring", "Minimal", "Quirky", "Trustworthy"];

export function voiceSample(v: BrandVoice, businessName: string) {
  const name = businessName.trim() || "our team";
  const opener =
    v.formality > 66 ? `We are pleased to share something new from ${name}.` : v.formality > 33 ? `Something new just landed at ${name}.` : `Okay, you're gonna love this one.`;
  const body =
    v.boldness > 66
      ? v.expertise > 55
        ? "Crafted with obsessive attention to every detail. Nothing else comes close."
        : "It's the best thing we've made. Period."
      : v.expertise > 55
        ? "Every detail was tested and refined before it reached you."
        : "We think it might just make your week a little better.";
  const twist = v.playfulness > 66 ? (v.formality > 60 ? " (Yes, we're rather excited.)" : " (Yes, we did a happy dance.)") : "";
  const close = v.formality > 66 ? "Discover it today." : v.boldness > 60 ? "Go see for yourself →" : "Come say hi and try it.";
  const emoji = v.emoji === "expressive" ? " ✨🔥🙌" : v.emoji === "light" ? " ✨" : "";
  return `${opener} ${body}${twist} ${close}${emoji}`;
}

export function VoicePreview({ voice, businessName, hue }: { voice: BrandVoice; businessName: string; hue?: number }) {
  const sample = voiceSample(voice, businessName);
  return (
    <div className="glow-border relative overflow-hidden rounded-2xl bg-white/[0.025] p-4">
      <div className="mb-2.5 flex items-center gap-2">
        <RiavelonOrb size={18} hue={hue} state="idle" />
        <span className="label-mono">How Riavelon will sound</span>
      </div>
      <AnimatePresence mode="wait">
        <motion.p key={sample} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }} className="text-[15px] leading-relaxed text-fg">
          “{sample}”
        </motion.p>
      </AnimatePresence>
      {voice.personality.length > 0 && <p className="mt-2 text-xs text-fg-subtle">Personality: {voice.personality.join(" · ")}</p>}
    </div>
  );
}

export function VoiceEditor({ value, onChange, businessName, hue }: { value: BrandVoice; onChange: (v: BrandVoice) => void; businessName: string; hue?: number }) {
  const set = (patch: Partial<BrandVoice>) => onChange({ ...value, ...patch });
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <div className="flex flex-col gap-5">
        {DIALS.map((d) => (
          <div key={d.key}>
            <div className="mb-2 flex items-center justify-between text-[13px]">
              <span className={value[d.key] <= 40 ? "font-medium text-fg" : "text-fg-subtle"}>{d.low}</span>
              <span className={value[d.key] >= 60 ? "font-medium text-fg" : "text-fg-subtle"}>{d.high}</span>
            </div>
            <Slider value={[value[d.key]]} min={0} max={100} step={1} onValueChange={([n]) => set({ [d.key]: n })} aria-label={`${d.low} to ${d.high}`} />
          </div>
        ))}
        <Field label="Emoji">
          <SegmentedControl
            value={value.emoji}
            onChange={(emoji) => set({ emoji })}
            options={[
              { value: "none", label: "None" },
              { value: "light", label: "A little ✨" },
              { value: "expressive", label: "Expressive 🔥" },
            ]}
          />
        </Field>
        <Field label="Brand personality" hint="Pick a few words that describe how you want to come across.">
          <ChipsInput value={value.personality} onChange={(personality) => set({ personality })} suggestions={PERSONALITY} max={8} placeholder="Add a trait" />
        </Field>
      </div>
      <div className="flex flex-col gap-4">
        <VoicePreview voice={value} businessName={businessName} hue={hue} />
        <Field label="A caption you love (optional)" hint="Yours or anyone's. Riavelon studies the rhythm and word choice.">
          <Textarea value={value.sampleCaption} onChange={(e) => set({ sampleCaption: e.target.value })} placeholder="Paste a caption that sounds exactly like you…" rows={5} maxLength={2200} />
        </Field>
      </div>
    </div>
  );
}
