"use client";

import { useState, useTransition } from "react";
import { Repeat } from "lucide-react";
import { toast } from "sonner";
import { WORK_TYPES } from "@riavelon/core/work-types";
import { Button, Field, Input, Textarea } from "@/components/ui";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import type { ResponsibilityDraft } from "@/features/responsibilities/dto";
import { saveResponsibility } from "@/features/responsibilities/actions";
import { cn } from "@/lib/utils";
import { ScheduleBuilder } from "./schedule-builder";
import { WORK_TYPE_ICONS } from "./work-type-icon";

export function ResponsibilityEditor({ draft, timezone, onClose }: { draft: ResponsibilityDraft | null; timezone: string; onClose: () => void }) {
  return (
    <Dialog open={draft !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="lg">{draft && <EditorForm key={draft.id ?? draft.name} initial={draft} timezone={timezone} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function EditorForm({ initial, timezone, onDone }: { initial: ResponsibilityDraft; timezone: string; onDone: () => void }) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (patch: Partial<ResponsibilityDraft>) => setDraft((d) => ({ ...d, ...patch }));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    start(async () => {
      const result = await saveResponsibility(draft);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(draft.id ? "Responsibility updated" : "Added to Riavelon's job description");
      onDone();
    });
  };

  return (
    <form onSubmit={submit}>
      <DialogHeader
        icon={<Repeat className="size-5" />}
        title={draft.id ? "Edit responsibility" : "New responsibility"}
        description="A recurring duty. Each time it comes due, Riavelon opens an assignment, does the work and hands it in for your review."
      />

      <div className="flex flex-col gap-5">
        <Field label="Name">
          <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="Keep the calendar full" maxLength={80} autoFocus />
        </Field>

        <Field label="Kind of work">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Kind of work">
            {WORK_TYPES.map((work) => {
              const Icon = WORK_TYPE_ICONS[work.id];
              const active = draft.type === work.id;
              return (
                <button
                  key={work.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  title={work.tagline}
                  onClick={() => set({ type: work.id })}
                  className={cn(
                    "flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-[13px] transition-all",
                    active ? "border-primary/50 bg-primary/12 text-fg shadow-[0_0_24px_-8px_rgb(139_124_255/0.8)]" : "border-border text-fg-muted hover:border-border-strong hover:text-fg",
                  )}
                >
                  <Icon className={cn("size-4 shrink-0", active ? "text-primary" : "text-fg-subtle")} aria-hidden />
                  <span className="truncate font-medium">{work.label}</span>
                </button>
              );
            })}
          </div>
        </Field>

        <Field label="Standing instruction" hint={`${draft.instruction.length}/4000 · Write it like you'd brief a new hire: the goal, what good looks like, what to avoid.`}>
          <Textarea
            value={draft.instruction}
            onChange={(e) => set({ instruction: e.target.value })}
            placeholder="Every week, plan and draft four posts that rotate through our content pillars…"
            maxLength={4000}
            className="min-h-32"
          />
        </Field>

        <Field label="Schedule">
          <ScheduleBuilder value={draft.schedule} onChange={(schedule) => set({ schedule })} timezone={timezone} />
        </Field>

        <label className="flex items-center justify-between gap-4 rounded-xl border border-border px-4 py-3">
          <span>
            <span className="block text-[13px] font-medium">Active</span>
            <span className="block text-xs text-fg-muted">Paused duties keep their settings but don&apos;t create assignments.</span>
          </span>
          <Switch checked={draft.enabled} onCheckedChange={(enabled) => set({ enabled })} />
        </label>

        {error && <p className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-[13px] text-danger">{error}</p>}
      </div>

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={pending}>
          {draft.id ? "Save changes" : "Add responsibility"}
        </Button>
      </DialogFooter>
    </form>
  );
}
