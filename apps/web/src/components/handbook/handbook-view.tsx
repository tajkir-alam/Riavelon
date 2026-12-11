"use client";

/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { Ban, Building2, GraduationCap, MessageSquareQuote, Palette, RefreshCw, Sparkles, Target, Users } from "lucide-react";
import { toast } from "sonner";
import { PLATFORMS } from "@riavelon/core/domain";
import { RiavelonOrb } from "@/components/riavelon/orb";
import { Button, Card } from "@/components/ui";
import { askRiavelonToReview } from "@/features/handbook/actions";
import type { HandbookDraft } from "@/features/handbook/schema";
import { BrandKitPreview, LookEditor } from "./brand-look";
import { LearnedPreferences, type PreferenceDTO } from "./preferences";
import { Chips, Entry, HandbookSection } from "./section-card";
import { AudienceFields, BusinessFields, GoalsFields, RulesFields } from "./sections";
import { VoiceEditor, VoicePreview } from "./voice-editor";

const TOC = [
  { id: "notes", label: "Riavelon's notes" },
  { id: "business", label: "Business" },
  { id: "audience", label: "Audience" },
  { id: "voice", label: "Voice" },
  { id: "brand", label: "Brand kit" },
  { id: "goals", label: "Goals & channels" },
  { id: "rules", label: "Always & never" },
  { id: "learned", label: "Learned preferences" },
];

const DIALS = [
  { key: "formality", low: "Casual", high: "Formal" },
  { key: "playfulness", low: "Serious", high: "Playful" },
  { key: "boldness", low: "Understated", high: "Bold" },
  { key: "expertise", low: "Plain-spoken", high: "Expert" },
] as const;

export function HandbookView({
  initial,
  summary: initialSummary,
  preferences,
  canEdit,
  employee,
  updatedAt,
}: {
  initial: HandbookDraft;
  summary: string;
  preferences: PreferenceDTO[];
  canEdit: boolean;
  employee: { name: string; hue: number };
  updatedAt: string;
}) {
  const [h, setH] = useState(initial);
  const [summary, setSummary] = useState(initialSummary);
  const [reading, setReading] = useState(false);
  const saved = (patch: Partial<HandbookDraft>) => setH((current) => ({ ...current, ...patch }));
  const common = { value: h, onSaved: saved, canEdit };

  const reread = async () => {
    setReading(true);
    const result = await askRiavelonToReview({});
    setReading(false);
    if (!result.ok) return toast.error(result.error);
    if (!result.data.reviewed) return toast.error(`${employee.name} couldn't read the handbook. Check the Claude key in Settings → Tools.`);
    setSummary(result.data.summary);
    toast.success(`${employee.name} re-read the handbook and updated the notes.`);
  };

  return (
    <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <section id="notes" className="glow-border relative scroll-mt-24 overflow-hidden rounded-[var(--radius-xl)] bg-white/[0.025] p-6">
          <div className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-primary/20 blur-3xl" />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <RiavelonOrb size={40} hue={employee.hue} state={reading ? "thinking" : "idle"} />
              <div>
                <h2 className="text-[17px] font-semibold tracking-tight">{employee.name}&apos;s notes</h2>
                <p className="text-[13px] text-fg-muted">What {employee.name} understood from this handbook, in their own words.</p>
              </div>
            </div>
            {canEdit && (
              <Button size="sm" variant="secondary" onClick={reread} loading={reading}>
                {!reading && <RefreshCw />} Ask {employee.name} to re-read
              </Button>
            )}
          </div>
          <div className="relative mt-5">
            {summary ? (
              <div className="prose-riavelon text-[14px]"><ReactMarkdown>{summary}</ReactMarkdown></div>
            ) : (
              <p className="text-sm text-fg-muted">No notes yet. After you add a Claude API key, ask {employee.name} to read the handbook.</p>
            )}
          </div>
        </section>

        <HandbookSection
          {...common}
          id="business"
          title="Business"
          icon={<Building2 />}
          description="Who you are and what you sell."
          fields={["businessName", "tagline", "industry", "description", "website", "location", "offerings"]}
          view={
            <div className="flex flex-col gap-5">
              <div>
                <p className="text-2xl font-semibold tracking-tight">{h.businessName}</p>
                {h.tagline && <p className="mt-1 text-[15px] text-fg-muted">{h.tagline}</p>}
              </div>
              <dl className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                <Entry label="Industry">{h.industry}</Entry>
                <Entry label="Location">{h.location}</Entry>
                <Entry label="Website">{h.website && <a href={h.website.startsWith("http") ? h.website : `https://${h.website}`} target="_blank" rel="noreferrer" className="text-accent hover:underline">{h.website.replace(/^https?:\/\//, "")}</a>}</Entry>
              </dl>
              <dl className="grid gap-5">
                <Entry label="About">{h.description}</Entry>
                <Entry label="Products & services">{h.offerings}</Entry>
              </dl>
            </div>
          }
          edit={(d, change) => <BusinessFields value={d} onChange={change} />}
        />

        <HandbookSection
          {...common}
          id="audience"
          title="Audience"
          icon={<Users />}
          description="The people every post is written for."
          fields={["audience", "audiencePains", "competitors"]}
          view={
            <dl className="grid gap-5">
              <Entry label="Customers">{h.audience}</Entry>
              <Entry label="Wants & struggles">{h.audiencePains}</Entry>
              <Entry label="Competitors & inspiration">{h.competitors}</Entry>
            </dl>
          }
          edit={(d, change) => <AudienceFields value={d} onChange={change} />}
        />

        <HandbookSection
          {...common}
          id="voice"
          title="Voice"
          icon={<MessageSquareQuote />}
          description="How the brand sounds in every caption."
          fields={["voice"]}
          view={
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="flex flex-col gap-4">
                {DIALS.map((d) => (
                  <div key={d.key}>
                    <div className="mb-1.5 flex justify-between text-xs text-fg-muted"><span>{d.low}</span><span>{d.high}</span></div>
                    <div className="relative h-1.5 rounded-full bg-white/[0.07]">
                      <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_10px_rgb(139_124_255/0.8)]" style={{ left: `${h.voice[d.key]}%` }} />
                    </div>
                  </div>
                ))}
                <Entry label="Emoji">{{ none: "No emoji", light: "A little ✨", expressive: "Expressive 🔥" }[h.voice.emoji]}</Entry>
              </div>
              <div className="flex flex-col gap-4">
                <VoicePreview voice={h.voice} businessName={h.businessName} hue={employee.hue} />
                {h.voice.sampleCaption && <Entry label="A caption you love">“{h.voice.sampleCaption}”</Entry>}
              </div>
            </div>
          }
          edit={(d, change) => <VoiceEditor value={d.voice} onChange={(voice) => change({ voice })} businessName={d.businessName} hue={employee.hue} />}
        />

        <HandbookSection
          {...common}
          id="brand"
          title="Brand kit"
          icon={<Palette />}
          description="Used in every graphic, poster and video."
          fields={["colors", "fonts", "logoAssetId"]}
          view={
            <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
              <div className="flex flex-col gap-5">
                <div>
                  <span className="label-mono">Colours</span>
                  <div className="mt-2 grid grid-cols-5 gap-2">
                    {(Object.entries(h.colors) as [string, string][]).map(([role, hex]) => (
                      <div key={role} className="text-center">
                        <div className="aspect-square rounded-xl ring-1 ring-white/15" style={{ background: hex }} />
                        <div className="mt-1.5 text-[11px] text-fg-muted capitalize">{role}</div>
                        <div className="font-mono text-[10px] text-fg-subtle">{hex}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-4">
                  <Entry label="Headings"><span className="text-xl" style={{ fontFamily: `'${h.fonts.heading}'` }}>{h.fonts.heading}</span></Entry>
                  <Entry label="Body"><span className="text-base" style={{ fontFamily: `'${h.fonts.body}'` }}>{h.fonts.body}</span></Entry>
                </dl>
                <Entry label="Logo" empty="No logo uploaded">{h.logoAssetId && <img src={`/api/assets/${h.logoAssetId}`} alt="Logo" className="bg-checker h-16 rounded-lg object-contain p-1" />}</Entry>
              </div>
              <BrandKitPreview colors={h.colors} fonts={h.fonts} logoAssetId={h.logoAssetId} businessName={h.businessName} tagline={h.tagline} />
            </div>
          }
          edit={(d, change) => <LookEditor colors={d.colors} fonts={d.fonts} logoAssetId={d.logoAssetId} onChange={change} />}
        />

        <HandbookSection
          {...common}
          id="goals"
          title="Goals & channels"
          icon={<Target />}
          description="What success looks like and where we show up."
          fields={["goals", "contentPillars", "platforms", "postsPerWeek", "hashtags", "language"]}
          view={
            <dl className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Entry label="Goals">{h.goals.length ? <Chips items={h.goals} /> : null}</Entry>
              <Entry label="Content pillars">{h.contentPillars.length ? <Chips items={h.contentPillars} /> : null}</Entry>
              <Entry label="Platforms">
                {h.platforms.length ? (
                  <div className="flex flex-wrap gap-1.5">
                    {h.platforms.map((p) => (
                      <span key={p} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-white/[0.03] px-2.5 py-1 text-[13px]">
                        <span className="size-2 rounded-full" style={{ background: PLATFORMS[p].color }} />
                        {PLATFORMS[p].label}
                      </span>
                    ))}
                  </div>
                ) : null}
              </Entry>
              <Entry label="Cadence">{`${h.postsPerWeek} posts per week · in ${h.language}`}</Entry>
              <Entry label="Brand hashtags">{h.hashtags.length ? <Chips items={h.hashtags} prefix="#" /> : null}</Entry>
            </dl>
          }
          edit={(d, change) => <GoalsFields value={d} onChange={change} />}
        />

        <HandbookSection
          {...common}
          id="rules"
          title="Always & never"
          icon={<Ban />}
          description="Hard rules Riavelon follows on every piece of work."
          fields={["doRules", "dontRules"]}
          view={
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {([["Always", h.doRules, "bg-success"], ["Never", h.dontRules, "bg-danger"]] as const).map(([label, rules, dot]) => (
                <Entry key={label} label={label} empty="No rules yet">
                  {rules.length ? (
                    <ul className="flex flex-col gap-1.5">
                      {rules.map((r) => (
                        <li key={r} className="flex items-start gap-2.5"><span className={`mt-2 size-1.5 shrink-0 rounded-full ${dot}`} />{r}</li>
                      ))}
                    </ul>
                  ) : null}
                </Entry>
              ))}
            </div>
          }
          edit={(d, change) => <RulesFields value={d} onChange={change} />}
        />

        <section id="learned" className="glass scroll-mt-24 rounded-[var(--radius-xl)]">
          <header className="flex items-start gap-3 border-b border-border px-6 py-5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-aurora-soft text-primary ring-1 ring-white/10"><GraduationCap className="size-4" /></span>
            <div>
              <h2 className="text-[17px] font-semibold tracking-tight">Learned preferences</h2>
              <p className="mt-0.5 text-[13px] text-fg-muted">Lessons from your feedback. These override everything else.</p>
            </div>
          </header>
          <div className="px-6 py-5">
            <LearnedPreferences initial={preferences} canEdit={canEdit} employeeName={employee.name} />
          </div>
        </section>
      </div>

      <aside className="hidden xl:block">
        <div className="sticky top-24 flex flex-col gap-4">
          <Card className="p-4">
            <span className="label-mono">Contents</span>
            <nav className="mt-3 flex flex-col">
              {TOC.map((t) => (
                <a key={t.id} href={`#${t.id}`} className="rounded-lg px-2.5 py-1.5 text-[13px] text-fg-muted transition hover:bg-surface-hover hover:text-fg">{t.label}</a>
              ))}
            </nav>
          </Card>
          <BrandKitPreview colors={h.colors} fonts={h.fonts} logoAssetId={h.logoAssetId} businessName={h.businessName} tagline={h.tagline} />
          <p className="flex items-center gap-1.5 px-1 text-[11px] text-fg-subtle">
            <Sparkles className="size-3" /> Last updated {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(updatedAt))}
          </p>
        </div>
      </aside>
    </div>
  );
}
