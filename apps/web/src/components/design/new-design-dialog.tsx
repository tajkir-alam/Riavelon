"use client";

import { useMemo, useState, useTransition } from "react";
import { useOnChange } from "@/lib/use-on-change";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, FilePlus2, Palette } from "lucide-react";
import { createFromTemplate, DESIGN_PRESETS, DESIGN_TEMPLATES, getPreset, getTemplate, type DesignPreset } from "@riavelon/core/design";
import type { BrandKit } from "@riavelon/core/domain";
import { Button, Input } from "@/components/ui";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { createDesignAction } from "@/features/designs/actions";
import { cn } from "@/lib/utils";
import { DesignThumb } from "./design-thumb";

const GROUPS = ["Social", "Story & Reel", "Banner", "Print"] as const;

function AspectIcon({ preset, active }: { preset: DesignPreset; active: boolean }) {
  const ratio = preset.width / preset.height;
  const w = ratio >= 1 ? 22 : 22 * ratio;
  const h = ratio >= 1 ? 22 / ratio : 22;
  return (
    <span className="grid size-6 shrink-0 place-items-center">
      <span className={cn("rounded-[3px] border-[1.5px] transition-colors", active ? "border-primary bg-primary/25" : "border-fg-subtle")} style={{ width: w, height: h }} />
    </span>
  );
}

export function NewDesignDialog({ open, onOpenChange, kit, initialTemplate }: { open: boolean; onOpenChange: (open: boolean) => void; kit: BrandKit; initialTemplate?: string | null }) {
  const router = useRouter();
  const [presetId, setPresetId] = useState("ig-square");
  const [templateId, setTemplateId] = useState<string | null>(initialTemplate ?? null);
  const [name, setName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [pending, startTransition] = useTransition();

  useOnChange(open, (isOpen) => {
    if (!isOpen) return;
    setTemplateId(initialTemplate ?? null);
    setNameTouched(false);
  });

  const preset = getPreset(presetId)!;
  const template = templateId ? getTemplate(templateId) : undefined;
  const suggestedName = template ? template.name : `Untitled ${preset.label}`;
  const finalName = nameTouched ? name : suggestedName;

  const previews = useMemo(() => DESIGN_TEMPLATES.map((t) => ({ template: t, doc: createFromTemplate(t.id, presetId, {}, kit) })), [presetId, kit]);

  const create = () =>
    startTransition(async () => {
      const result = await createDesignAction({ name: finalName.trim() || suggestedName, preset: presetId, templateId: templateId ?? undefined });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      onOpenChange(false);
      router.push(`/studio/${result.data.id}`);
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="full" className="flex h-[min(820px,92dvh)] flex-col">
        <DialogHeader icon={<Palette className="size-5" />} title="New design" description="Pick a format and a starting layout. Your brand colors, fonts and logo are applied automatically." />
        <div className="flex min-h-0 flex-1 flex-col gap-5 md:flex-row">
          <div className="shrink-0 space-y-4 overflow-y-auto md:w-60 md:pr-1">
            {GROUPS.map((group) => (
              <div key={group}>
                <div className="label-mono mb-1.5">{group}</div>
                <div className="space-y-0.5">
                  {DESIGN_PRESETS.filter((p) => p.group === group).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPresetId(p.id)}
                      className={cn("flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface-hover", p.id === presetId && "bg-primary/12 ring-1 ring-primary/30")}
                    >
                      <AspectIcon preset={p} active={p.id === presetId} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] text-fg">{p.label}</span>
                        <span className="block font-mono text-[10px] text-fg-subtle">{p.width} × {p.height}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto rounded-2xl border border-border bg-black/20 p-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              <button
                type="button"
                onClick={() => setTemplateId(null)}
                className={cn("group relative flex flex-col overflow-hidden rounded-xl border text-left transition-all hover:-translate-y-0.5", templateId === null ? "border-primary ring-2 ring-primary/40" : "border-border hover:border-primary/40")}
              >
                <div className="grid place-items-center bg-[repeating-linear-gradient(45deg,rgb(255_255_255/0.03)_0_10px,transparent_10px_20px)]" style={{ aspectRatio: `${preset.width} / ${preset.height}` }}>
                  <FilePlus2 className="size-7 text-fg-subtle transition-colors group-hover:text-primary" />
                </div>
                <div className="border-t border-border px-2.5 py-2 text-xs text-fg">Blank canvas</div>
              </button>
              {previews.map(({ template: t, doc }) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTemplateId(t.id)}
                  className={cn("group relative flex flex-col overflow-hidden rounded-xl border text-left transition-all hover:-translate-y-0.5", templateId === t.id ? "border-primary ring-2 ring-primary/40" : "border-border hover:border-primary/40")}
                >
                  <DesignThumb doc={doc} kit={kit} maxSize={360} />
                  <div className="border-t border-border px-2.5 py-2">
                    <div className="truncate text-xs text-fg">{t.name}</div>
                    <div className="truncate text-[11px] text-fg-subtle">{t.description}</div>
                  </div>
                  {templateId === t.id && (
                    <span className="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-aurora text-white shadow-lg">
                      <Check className="size-3.5" />
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-5 flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center">
          <Input
            value={finalName}
            onChange={(e) => {
              setNameTouched(true);
              setName(e.target.value);
            }}
            maxLength={120}
            placeholder="Design name"
            className="sm:max-w-sm"
            onKeyDown={(e) => e.key === "Enter" && create()}
          />
          <div className="text-xs text-fg-muted sm:ml-auto">
            {preset.label} · {template ? template.name : "Blank"}
          </div>
          <Button variant="primary" onClick={create} loading={pending}>
            Create design
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
