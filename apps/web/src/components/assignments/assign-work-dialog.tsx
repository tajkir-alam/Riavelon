"use client";

import { useMemo, useState, useTransition } from "react";
import { useOnChange } from "@/lib/use-on-change";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, CalendarClock, ImagePlus, Paperclip, Send, X } from "lucide-react";
import { toast } from "sonner";
import type { AssignmentType } from "@riavelon/core/db/schema";
import type { BriefValue, PlatformId } from "@riavelon/core/domain";
import { defaultBriefFields, getWorkType, WORK_TYPES, type BriefField } from "@riavelon/core/work-types";
import { AssetPicker } from "@/components/assets/asset-picker";
import { AssetThumb } from "@/components/assets/asset-thumb";
import { RiavelonOrb } from "@/components/riavelon/orb";
import { useShell } from "@/components/shell/shell-context";
import { useUi } from "@/components/shell/ui-store";
import { Button, Field, Input, SegmentedControl, Textarea } from "@/components/ui";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import type { AssetDTO } from "@/features/assets/dto";
import { assignWork } from "@/features/assignments/actions";
import { cn } from "@/lib/utils";
import { WORK_HUES, WORK_ICONS } from "./meta";
import { PlatformPicker } from "./platform-picker";

type Priority = "low" | "normal" | "high" | "urgent";

type Draft = {
  type: AssignmentType;
  title: string;
  instructions: string;
  fields: Record<string, BriefValue>;
  platforms: PlatformId[];
  references: AssetDTO[];
  priority: Priority;
  due: string;
};

const blank = (type: AssignmentType, platforms: PlatformId[]): Draft => ({
  type,
  title: "",
  instructions: "",
  fields: defaultBriefFields(type),
  platforms,
  references: [],
  priority: "normal",
  due: "",
});

export function AssignWorkDialog({ defaultPlatforms }: { defaultPlatforms: PlatformId[] }) {
  const { employee } = useShell();
  const router = useRouter();
  const open = useUi((s) => s.assignOpen);
  const preset = useUi((s) => s.assignPreset);
  const setOpen = useUi((s) => s.setAssignOpen);
  const [step, setStep] = useState<"type" | "brief">("type");
  const [draft, setDraft] = useState<Draft>(() => blank("posts", defaultPlatforms));
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  useOnChange(open, (isOpen) => {
    if (!isOpen) return;
    if (preset?.type) {
      setDraft({ ...blank(preset.type, defaultPlatforms), title: preset.title ?? "", instructions: preset.instructions ?? "" });
      setStep("brief");
    } else {
      setDraft(blank("posts", defaultPlatforms));
      setStep("type");
    }
  });

  const work = getWorkType(draft.type);
  const Icon = WORK_ICONS[draft.type];
  const patch = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  const setField = (key: string, value: BriefValue) => setDraft((d) => ({ ...d, fields: { ...d.fields, [key]: value } }));

  const missing = useMemo(() => {
    if (draft.title.trim().length < 3) return "Give it a short title";
    const field = work.fields.find((f) => f.required && !String(draft.fields[f.key] ?? "").trim());
    if (field) return `Fill in “${field.label}”`;
    if (work.usesPlatforms && !draft.platforms.length) return "Pick at least one platform";
    return null;
  }, [draft, work]);

  function pickType(type: AssignmentType) {
    setDraft((d) => ({ ...blank(type, d.platforms.length ? d.platforms : defaultPlatforms), title: d.title, instructions: d.instructions, references: d.references, priority: d.priority, due: d.due }));
    setStep("brief");
  }

  function submit() {
    if (missing) return toast.error(missing);
    startTransition(async () => {
      const result = await assignWork({
        type: draft.type,
        title: draft.title,
        instructions: draft.instructions,
        fields: draft.fields,
        platforms: draft.platforms,
        referenceAssetIds: draft.references.map((a) => a.id),
        priority: draft.priority,
        dueAt: draft.due ? new Date(draft.due).toISOString() : null,
      });
      if (!result.ok) return void toast.error(result.error);
      toast.success(`Assigned #${result.data.number} to ${employee.name}`, { description: `${employee.name} is picking it up now.` });
      setOpen(false);
      router.push(`/assignments/${result.data.id}`);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent size="xl" className="p-0" aria-describedby={undefined} onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="flex items-center gap-3 border-b border-border px-6 py-4">
          <RiavelonOrb size={34} hue={employee.hue} state="idle" />
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold tracking-tight">Assign work to {employee.name}</h2>
            <p className="text-[12.5px] text-fg-muted">A clear brief gets better work. {employee.name} asks if something is missing.</p>
          </div>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {step === "type" ? (
            <motion.div key="type" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.18 }} className="p-4 sm:p-6">
              <p className="label-mono mb-3">What kind of work?</p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {WORK_TYPES.map((w) => {
                  const TypeIcon = WORK_ICONS[w.id];
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => pickType(w.id)}
                      className="group glass relative flex items-start gap-3 overflow-hidden rounded-2xl p-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-border-strong sm:block sm:p-4"
                    >
                      <div className="pointer-events-none absolute -top-12 -right-12 size-32 rounded-full opacity-0 blur-2xl transition-opacity group-hover:opacity-40" style={{ background: WORK_HUES[w.id] }} />
                      <div className="grid size-9 shrink-0 place-items-center rounded-xl ring-1 ring-white/10 sm:mb-3" style={{ background: `${WORK_HUES[w.id]}22`, color: WORK_HUES[w.id] }}>
                        <TypeIcon className="size-[18px]" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[14px] font-semibold">{w.label}</div>
                        <div className="mt-1 text-[12.5px] leading-snug text-fg-muted">{w.tagline}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          ) : (
            <motion.div key="brief" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }} transition={{ duration: 0.18 }}>
              <div className="grid grid-cols-1 gap-6 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_280px]">
                <div className="flex min-w-0 flex-col gap-4">
                  <button type="button" onClick={() => setStep("type")} className="inline-flex w-fit items-center gap-2 rounded-full border border-border bg-white/[0.03] py-1 pr-3 pl-1 text-[12.5px] text-fg-muted transition-colors hover:text-fg">
                    <span className="grid size-6 place-items-center rounded-full" style={{ background: `${WORK_HUES[draft.type]}26`, color: WORK_HUES[draft.type] }}>
                      <Icon className="size-3.5" />
                    </span>
                    {work.label}
                    <ArrowLeft className="size-3" />
                  </button>

                  <Field label="Title">
                    <Input autoFocus value={draft.title} maxLength={140} placeholder={work.titlePlaceholder} onChange={(e) => patch({ title: e.target.value })} />
                  </Field>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {work.fields.map((field) => (
                      <BriefInput key={field.key} field={field} value={draft.fields[field.key]} onChange={(v) => setField(field.key, v)} />
                    ))}
                  </div>

                  {work.usesPlatforms && (
                    <Field label="Platforms">
                      <PlatformPicker value={draft.platforms} onChange={(platforms) => patch({ platforms })} />
                    </Field>
                  )}

                  <Field label="Instructions" hint="Context, must-haves, things to avoid, links. Write it like you would to a new hire.">
                    <Textarea rows={5} value={draft.instructions} placeholder={work.instructionsPlaceholder} onChange={(e) => patch({ instructions: e.target.value })} />
                  </Field>
                </div>

                <aside className="flex flex-col gap-4 lg:border-l lg:border-border lg:pl-6">
                  <Field label="Priority">
                    <SegmentedControl
                      size="sm"
                      value={draft.priority}
                      onChange={(priority) => patch({ priority })}
                      options={[
                        { value: "low", label: "Low" },
                        { value: "normal", label: "Normal" },
                        { value: "high", label: "High" },
                        { value: "urgent", label: "Urgent" },
                      ]}
                    />
                  </Field>
                  <Field label="Deadline" hint="Optional. Riavelon plans around it.">
                    <div className="relative">
                      <CalendarClock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle" />
                      <Input type="datetime-local" className="pl-9 [color-scheme:dark]" value={draft.due} onChange={(e) => patch({ due: e.target.value })} />
                    </div>
                  </Field>
                  <Field label="References" hint="Photos, footage, logos or examples Riavelon should use.">
                    <div className="grid grid-cols-3 gap-2">
                      {draft.references.map((asset) => (
                        <div key={asset.id} className="group relative aspect-square overflow-hidden rounded-xl ring-1 ring-white/10">
                          <AssetThumb asset={asset} className="size-full" />
                          <button
                            type="button"
                            aria-label={`Remove ${asset.name}`}
                            onClick={() => patch({ references: draft.references.filter((a) => a.id !== asset.id) })}
                            className="absolute top-1 right-1 grid size-5 place-items-center rounded-full bg-black/70 opacity-0 transition-opacity group-hover:opacity-100"
                          >
                            <X className="size-3" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => setPickerOpen(true)}
                        className="grid aspect-square place-items-center rounded-xl border border-dashed border-border-strong text-fg-subtle transition-colors hover:border-primary/50 hover:text-fg"
                      >
                        {draft.references.length ? <ImagePlus className="size-5" /> : <Paperclip className="size-5" />}
                      </button>
                    </div>
                  </Field>
                </aside>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-border px-6 py-4">
                <p className={cn("text-[12.5px]", missing ? "text-fg-subtle" : "text-success")}>{missing ?? `${employee.name} will start right away.`}</p>
                <div className="flex gap-2">
                  <Button variant="ghost" onClick={() => setOpen(false)}>
                    Cancel
                  </Button>
                  <Button variant="primary" loading={pending} onClick={submit} disabled={Boolean(missing)}>
                    <Send />
                    Assign
                    <ArrowRight className="-mr-1" />
                  </Button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AssetPicker
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          multiple
          title="Add references"
          onSelect={(assets) => patch({ references: [...draft.references, ...assets.filter((a) => !draft.references.some((r) => r.id === a.id))].slice(0, 20) })}
        />
      </DialogContent>
    </Dialog>
  );
}

function BriefInput({ field, value, onChange }: { field: BriefField; value: BriefValue | undefined; onChange: (value: BriefValue) => void }) {
  const wide = field.kind === "textarea" || field.kind === "multiselect";
  const label = field.required ? field.label : <>{field.label} <span className="font-normal text-fg-subtle">· optional</span></>;
  return (
    <Field label={label} className={wide ? "sm:col-span-2" : undefined}>
      {field.kind === "text" && <Input value={String(value ?? "")} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} />}
      {field.kind === "textarea" && <Textarea rows={3} value={String(value ?? "")} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} />}
      {field.kind === "number" && (
        <Input type="number" min={field.min} max={field.max} value={value === undefined ? "" : String(value)} onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))} />
      )}
      {field.kind === "date" && <Input type="date" className="[color-scheme:dark]" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />}
      {field.kind === "select" && <Select value={String(value ?? "")} onValueChange={onChange} options={field.options ?? []} placeholder="Choose…" />}
      {field.kind === "multiselect" && (
        <div className="flex flex-wrap gap-1.5">
          {field.options?.map((option) => {
            const list = Array.isArray(value) ? value : [];
            const on = list.includes(option.value);
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={on}
                onClick={() => onChange(on ? list.filter((v) => v !== option.value) : [...list, option.value])}
                className={cn(
                  "h-8 rounded-full border px-3 text-[12.5px] font-medium transition-all",
                  on ? "border-primary/50 bg-primary/15 text-fg" : "border-border text-fg-muted hover:border-border-strong hover:text-fg",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      )}
    </Field>
  );
}
