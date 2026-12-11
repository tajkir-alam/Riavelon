"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { toast } from "sonner";
import type { EmployeeProfile } from "@riavelon/core/domain";
import { BrandKitPreview, LookEditor } from "@/components/handbook/brand-look";
import { AudienceFields, BusinessFields, GoalsFields, RulesFields } from "@/components/handbook/sections";
import { VoiceEditor } from "@/components/handbook/voice-editor";
import { RiavelonOrb } from "@/components/riavelon/orb";
import { browserTimeZone } from "@/components/settings/timezone-select";
import { Button, Progress } from "@/components/ui";
import { askRiavelonToReview, completeOnboarding, saveHandbook, saveOnboardingEmployee, type RiavelonNotes } from "@/features/handbook/actions";
import type { HandbookDraft, HandbookPatchInput } from "@/features/handbook/schema";
import { cn } from "@/lib/utils";
import { MeetRiavelon } from "./meet-riavelon";
import { RiavelonStep } from "./riavelon-step";
import { STEP_COOKIE, STEPS } from "./steps";

const MEET = STEPS.length - 1;

const FIELDS_BY_STEP: (keyof HandbookDraft)[][] = [
  ["businessName", "tagline", "industry", "description", "website", "location", "offerings"],
  ["audience", "audiencePains", "competitors"],
  ["voice"],
  ["colors", "fonts", "logoAssetId"],
  ["goals", "contentPillars", "platforms", "postsPerWeek", "hashtags", "doRules", "dontRules", "language"],
];

const pick = (draft: HandbookDraft, keys: (keyof HandbookDraft)[]) => Object.fromEntries(keys.map((k) => [k, draft[k]])) as HandbookPatchInput;

function rememberStep(index: number) {
  document.cookie = `${STEP_COOKIE}=${index}; path=/onboarding; max-age=${60 * 60 * 24 * 30}; samesite=lax`;
}

export function Interview({
  workspaceName,
  firstName,
  initialDraft,
  initialEmployee,
  initialStep,
  notes: initialNotes,
}: {
  workspaceName: string;
  firstName: string;
  initialDraft: HandbookDraft;
  initialEmployee: EmployeeProfile;
  initialStep: number | "meet";
  notes: RiavelonNotes;
}) {
  const [step, setStep] = useState(initialStep === "meet" ? MEET : initialStep);
  const [direction, setDirection] = useState(1);
  const [draft, setDraft] = useState<HandbookDraft>({ ...initialDraft, businessName: initialDraft.businessName || workspaceName });
  const [employee, setEmployee] = useState(initialEmployee);
  const [saving, setSaving] = useState(false);
  const [notes, setNotes] = useState<RiavelonNotes>(initialNotes);
  const [reading, setReading] = useState(false);
  const tzTouched = useRef(initialEmployee.timezone !== "UTC");

  const meta = STEPS[step];
  const progress = (step / MEET) * 100;

  const move = (to: number) => {
    if (!tzTouched.current) {
      tzTouched.current = true;
      setEmployee((e) => ({ ...e, timezone: browserTimeZone() }));
    }
    setDirection(to > step ? 1 : -1);
    setStep(to);
    rememberStep(to);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const review = async () => {
    setReading(true);
    const result = await askRiavelonToReview({});
    setReading(false);
    if (!result.ok) return toast.error(result.error);
    setNotes(result.data);
    if (!result.data.reviewed) toast.message("Riavelon couldn't read the handbook yet", { description: "Add a Claude API key in Settings → Tools and Riavelon will catch up." });
  };

  const next = async () => {
    if (step === 0 && !draft.businessName.trim()) return toast.error("Add the business name to continue.");
    setSaving(true);
    try {
      if (step < 5) {
        const result = await saveHandbook(pick(draft, FIELDS_BY_STEP[step]));
        if (!result.ok) return toast.error(result.error);
        move(step + 1);
        return;
      }
      const saved = await saveOnboardingEmployee(employee);
      if (!saved.ok) return toast.error(saved.error);
      const done = await completeOnboarding({});
      if (!done.ok) return toast.error(done.error);
      move(MEET);
      setSaving(false);
      await review();
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="relative min-h-dvh">
      <div className="mx-auto grid grid-cols-1 w-full max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:py-14">
        <aside className="lg:sticky lg:top-14 lg:self-start">
          <div className="flex items-center gap-3 lg:flex-col lg:items-start">
            <RiavelonOrb size={52} hue={employee.hue} state={reading || saving ? "thinking" : "working"} />
            <div>
              <p className="label-mono">First-day interview</p>
              <p className="mt-1 text-sm text-fg-muted">{employee.name} × {draft.businessName || workspaceName}</p>
            </div>
          </div>
          <ol className="mt-8 hidden flex-col gap-1 lg:flex">
            {STEPS.map((s, i) => {
              const done = i < step;
              const active = i === step;
              const reachable = i < step && step !== MEET;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    disabled={!reachable}
                    onClick={() => reachable && move(i)}
                    className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition", active ? "bg-white/[0.06] text-fg" : done ? "text-fg-muted hover:text-fg" : "text-fg-subtle")}
                  >
                    <span className={cn("grid size-6 place-items-center rounded-full border text-[11px] font-semibold", active ? "border-transparent bg-aurora text-white" : done ? "border-primary/40 bg-primary/15 text-primary" : "border-border-strong")}>
                      {done ? <Check className="size-3" /> : i + 1}
                    </span>
                    {s.label}
                  </button>
                </li>
              );
            })}
          </ol>
          <Progress value={progress} className="mt-5 lg:hidden" />
        </aside>

        <section className="min-w-0">
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={meta.id}
              custom={direction}
              initial={{ opacity: 0, x: direction * 28 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -28 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            >
              {step === MEET ? (
                <MeetRiavelon employee={employee} businessName={draft.businessName} firstName={firstName} notes={notes} reading={reading} onReview={review} />
              ) : (
                <>
                  <header className="mb-7">
                    <p className="label-mono mb-3">Step {step + 1} of {MEET}</p>
                    <h1 className="text-[34px] leading-[1.1] font-semibold tracking-tight">
                      {step === 0 && firstName ? <>Hi {firstName}! <span className="text-gradient">{meta.question}</span></> : <span className="text-gradient">{meta.question}</span>}
                    </h1>
                    <p className="mt-2 text-[15px] text-fg-muted">{meta.hint}</p>
                  </header>
                  <div className="glass-strong rounded-3xl p-5 sm:p-7">
                    {step === 0 && <BusinessFields value={draft} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} />}
                    {step === 1 && <AudienceFields value={draft} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} />}
                    {step === 2 && <VoiceEditor value={draft.voice} onChange={(voice) => setDraft((d) => ({ ...d, voice }))} businessName={draft.businessName} hue={employee.hue} />}
                    {step === 3 && (
                      <div className="grid grid-cols-1 gap-7 xl:grid-cols-[minmax(0,1fr)_20rem]">
                        <LookEditor colors={draft.colors} fonts={draft.fonts} logoAssetId={draft.logoAssetId} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} />
                        <div className="xl:sticky xl:top-6 xl:self-start">
                          <span className="label-mono">Live preview</span>
                          <BrandKitPreview className="mt-2" colors={draft.colors} fonts={draft.fonts} logoAssetId={draft.logoAssetId} businessName={draft.businessName} tagline={draft.tagline} />
                        </div>
                      </div>
                    )}
                    {step === 4 && (
                      <div className="flex flex-col gap-8">
                        <GoalsFields value={draft} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} />
                        <div className="h-px bg-border" />
                        <RulesFields value={draft} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} />
                      </div>
                    )}
                    {step === 5 && (
                      <RiavelonStep
                        value={employee}
                        onChange={(p) => {
                          if (p.timezone) tzTouched.current = true;
                          setEmployee((e) => ({ ...e, ...p }));
                        }}
                      />
                    )}
                  </div>
                  <div className="mt-6 flex items-center justify-between gap-3">
                    <Button variant="ghost" onClick={() => move(step - 1)} disabled={step === 0 || saving}>
                      <ArrowLeft /> Back
                    </Button>
                    <Button variant="primary" size="lg" onClick={next} loading={saving}>
                      {step === 5 ? `Hire ${employee.name || "Riavelon"}` : "Continue"} {!saving && <ArrowRight />}
                    </Button>
                  </div>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </section>
      </div>
    </main>
  );
}
