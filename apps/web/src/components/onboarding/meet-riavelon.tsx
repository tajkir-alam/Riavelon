"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import ReactMarkdown from "react-markdown";
import { ArrowRight, BookOpenText, Check, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import type { EmployeeProfile } from "@riavelon/core/domain";
import { getWorkType } from "@riavelon/core/work-types";
import { RiavelonOrb } from "@/components/riavelon/orb";
import { Badge, Button } from "@/components/ui";
import { assignStarter, dismissStarter, type RiavelonNotes } from "@/features/handbook/actions";

const READING_LINES = ["Reading about the business…", "Getting to know your audience…", "Studying your voice…", "Looking at your brand kit…", "Planning my first week…"];

function Reading({ name, hue }: { name: string; hue: number }) {
  const [line, setLine] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setLine((l) => (l + 1) % READING_LINES.length), 2600);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="flex flex-col items-center py-16 text-center">
      <div className="relative">
        <div className="absolute inset-0 animate-ping rounded-full bg-primary/20" />
        <RiavelonOrb size={120} hue={hue} state="thinking" />
      </div>
      <h2 className="mt-10 text-2xl font-semibold tracking-tight">{name} is reading your handbook</h2>
      <div className="mt-3 h-6">
        <AnimatePresence mode="wait">
          <motion.p
            key={line}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.3 }}
            className="text-sm text-fg-muted"
          >
            {READING_LINES[line]}
          </motion.p>
        </AnimatePresence>
      </div>
      <p className="mt-8 max-w-sm text-xs text-fg-subtle">This usually takes 10–30 seconds. Like any new hire, {name} takes notes before starting.</p>
    </div>
  );
}

export function MeetRiavelon({ employee, businessName, firstName, notes, reading, onReview }: { employee: EmployeeProfile; businessName: string; firstName: string; notes: RiavelonNotes; reading: boolean; onReview: () => void }) {
  const [starters, setStarters] = useState(notes.starters);
  const [busy, setBusy] = useState<number | null>(null);
  const [assigned, setAssigned] = useState<{ title: string; number: number; id: string }[]>([]);
  const [synced, setSynced] = useState(notes.starters);
  if (notes.starters !== synced) {
    setSynced(notes.starters);
    setStarters(notes.starters);
  }

  if (reading) return <Reading name={employee.name} hue={employee.hue} />;

  const assign = async (index: number) => {
    const { title } = starters[index];
    setBusy(index);
    const result = await assignStarter({ title });
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    setAssigned((a) => [...a, { title, ...result.data }]);
    setStarters((s) => s.filter((x) => x.title !== title));
    toast.success(`Assigned #${result.data.number}. ${employee.name} is on it.`);
  };

  const dismiss = async (title: string) => {
    setStarters((s) => s.filter((x) => x.title !== title));
    await dismissStarter({ title });
  };

  return (
    <div>
      <header className="mb-8 flex flex-wrap items-center gap-6">
        <RiavelonOrb size={88} hue={employee.hue} state="working" />
        <div className="min-w-0 flex-1">
          <p className="label-mono mb-2">Day one</p>
          <h1 className="text-[34px] leading-[1.1] font-semibold tracking-tight">
            Nice to meet you{firstName ? `, ${firstName}` : ""}. <span className="text-gradient">I&apos;m {employee.name}.</span>
          </h1>
          <p className="mt-2 text-[15px] text-fg-muted">Your new {employee.role.toLowerCase()} at {businessName}. Assign me work and I&apos;ll hand it in for your review.</p>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <section className="glass-strong rounded-3xl p-6">
          <div className="mb-4 flex items-center gap-2">
            <BookOpenText className="size-4 text-primary" />
            <h2 className="text-[15px] font-semibold">My notes on the business</h2>
          </div>
          {notes.summary ? (
            <div className="prose-riavelon text-[14px]">
              <ReactMarkdown>{notes.summary}</ReactMarkdown>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-border-strong p-5 text-sm text-fg-muted">
              <p>I haven&apos;t been able to read the handbook yet. Add a Claude API key in Settings → Tools, then ask me to read it. Your handbook is saved either way.</p>
              <Button size="sm" className="mt-4" onClick={onReview}><Sparkles /> Read the handbook now</Button>
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex items-center gap-2 px-1">
            <Sparkles className="size-4 text-accent" />
            <h2 className="text-[15px] font-semibold">What I suggest for my first week</h2>
          </div>
          <AnimatePresence initial={false}>
            {starters.map((s, i) => (
              <motion.article key={s.title} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} className="glass rounded-2xl p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Badge tone="primary">{getWorkType(s.type).label}</Badge>
                    <h3 className="mt-2 text-[15px] font-semibold">{s.title}</h3>
                    <p className="mt-1 text-[13px] text-fg-muted">{s.why}</p>
                  </div>
                  <button type="button" aria-label="Dismiss suggestion" onClick={() => dismiss(s.title)} className="rounded-lg p-1 text-fg-subtle hover:bg-surface-hover hover:text-fg"><X className="size-4" /></button>
                </div>
                <div className="mt-3 flex justify-end">
                  <Button size="sm" variant="primary" loading={busy === i} disabled={busy !== null} onClick={() => assign(i)}>Assign this</Button>
                </div>
              </motion.article>
            ))}
          </AnimatePresence>
          {assigned.map((a) => (
            <Link key={a.id} href={`/assignments/${a.id}`} className="flex items-center gap-3 rounded-2xl border border-success/30 bg-success/[0.06] px-4 py-3 text-sm transition hover:bg-success/10">
              <span className="grid size-6 place-items-center rounded-full bg-success/20 text-success"><Check className="size-3.5" /></span>
              <span className="flex-1 truncate">#{a.number} {a.title}</span>
              <span className="text-xs text-fg-muted">Assigned</span>
            </Link>
          ))}
          {!starters.length && !assigned.length && (
            <p className="rounded-2xl border border-dashed border-border-strong p-5 text-sm text-fg-muted">
              {notes.reviewed ? "No suggestions left. You can assign anything from your desk." : "Suggestions appear once I've read the handbook."}
            </p>
          )}
          <Button asChild variant="primary" size="lg" className="mt-3 self-end">
            <Link href="/">Go to my desk <ArrowRight /></Link>
          </Button>
        </section>
      </div>
    </div>
  );
}
