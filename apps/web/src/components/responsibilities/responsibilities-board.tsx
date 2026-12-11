"use client";

import { useEffect, useState, useTransition } from "react";
import { BriefcaseBusiness, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button, Card, EmptyState } from "@/components/ui";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/dialog";
import type { ResponsibilityDraft, ResponsibilityDTO } from "@/features/responsibilities/dto";
import type { ResponsibilityPreset } from "@/features/responsibilities/presets";
import { removeResponsibility } from "@/features/responsibilities/actions";
import { plural } from "@/lib/utils";
import { PresetGallery } from "./preset-gallery";
import { ResponsibilityCard } from "./responsibility-card";
import { ResponsibilityEditor } from "./responsibility-editor";

const BLANK: ResponsibilityDraft = {
  name: "",
  type: "posts",
  instruction: "",
  schedule: { frequency: "weekly", weekdays: [1], dayOfMonth: 1, time: "09:00" },
  enabled: true,
};

function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

type Props = {
  items: ResponsibilityDTO[];
  presets: ResponsibilityPreset[];
  timezone: string;
  employeeName: string;
  canManage: boolean;
};

export function ResponsibilitiesBoard({ items, presets, timezone, employeeName, canManage }: Props) {
  const now = useNow();
  const [draft, setDraft] = useState<ResponsibilityDraft | null>(null);
  const [deleting, setDeleting] = useState<ResponsibilityDTO | null>(null);

  const usedPresets = new Set(items.map((i) => i.name));
  const available = presets.filter((p) => !usedPresets.has(p.name));
  const fromPreset = (p: ResponsibilityPreset) => setDraft({ name: p.name, type: p.type, instruction: p.instruction, schedule: p.schedule, enabled: true });
  const active = items.filter((i) => i.enabled).length;

  return (
    <>
      {items.length === 0 ? (
        <EmptyState
          icon={<BriefcaseBusiness />}
          title={`Write ${employeeName}'s job description`}
          description={`Responsibilities are the recurring duties you'd list when hiring: "keep the calendar full", "a reel every week". Each time one comes due, ${employeeName} opens an assignment, does the work and hands it in for your review, without being asked.`}
          action={
            canManage && (
              <Button variant="primary" onClick={() => setDraft(BLANK)}>
                <Plus /> Add a responsibility
              </Button>
            )
          }
          className="mb-8"
        />
      ) : (
        <section aria-label="Responsibilities" className="mb-10">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] text-fg-muted">
              {plural(items.length, "duty", "duties")} · <span className="text-fg">{active} active</span> · times in {timezone}
            </p>
            {canManage && (
              <Button size="sm" variant="primary" onClick={() => setDraft(BLANK)}>
                <Plus /> New responsibility
              </Button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {items.map((item) => (
              <ResponsibilityCard
                key={item.id}
                item={item}
                timezone={timezone}
                now={now}
                canManage={canManage}
                onEdit={() => setDraft({ id: item.id, name: item.name, type: item.type, instruction: item.instruction, schedule: item.schedule, enabled: item.enabled })}
                onDelete={() => setDeleting(item)}
              />
            ))}
          </div>
        </section>
      )}

      {canManage && available.length > 0 && (
        <Card className="p-5">
          <div className="mb-4 flex items-start gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-aurora-soft text-primary ring-1 ring-white/10">
              <Sparkles className="size-4" aria-hidden />
            </span>
            <div>
              <h2 className="text-[15px] font-semibold tracking-tight">Common duties for this role</h2>
              <p className="mt-0.5 text-[13px] text-fg-muted">Start from a proven duty and adjust the instruction and schedule to taste.</p>
            </div>
          </div>
          <PresetGallery presets={available} onPick={fromPreset} />
        </Card>
      )}

      <ResponsibilityEditor draft={draft} timezone={timezone} onClose={() => setDraft(null)} />
      <DeleteDialog item={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}

function DeleteDialog({ item, onClose }: { item: ResponsibilityDTO | null; onClose: () => void }) {
  const [pending, start] = useTransition();
  const confirm = () =>
    start(async () => {
      if (!item) return;
      const result = await removeResponsibility({ id: item.id });
      if (!result.ok) return void toast.error(result.error);
      toast.success(`Removed “${item.name}”`);
      onClose();
    });

  return (
    <Dialog open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="sm">
        <DialogHeader
          icon={<Trash2 className="size-5" />}
          title="Remove this responsibility?"
          description={item ? `“${item.name}” will stop creating assignments. Assignments it already created stay where they are.` : undefined}
        />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Keep it
          </Button>
          <Button variant="danger" onClick={confirm} loading={pending}>
            Remove
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
