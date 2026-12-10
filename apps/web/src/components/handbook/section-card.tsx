"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui";
import { saveHandbook } from "@/features/handbook/actions";
import type { HandbookDraft, HandbookPatchInput } from "@/features/handbook/schema";

export type SectionProps = {
  id: string;
  title: string;
  icon: React.ReactNode;
  description: string;
  fields: (keyof HandbookDraft)[];
  value: HandbookDraft;
  onSaved: (patch: Partial<HandbookDraft>) => void;
  canEdit: boolean;
  view: React.ReactNode;
  edit: (draft: HandbookDraft, change: (patch: Partial<HandbookDraft>) => void) => React.ReactNode;
};

export function HandbookSection({ id, title, icon, description, fields, value, onSaved, canEdit, view, edit }: SectionProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);

  const start = () => {
    setDraft(value);
    setEditing(true);
  };

  const save = async () => {
    const patch = Object.fromEntries(fields.map((f) => [f, draft[f]])) as Partial<HandbookDraft>;
    setSaving(true);
    const result = await saveHandbook(patch as HandbookPatchInput);
    setSaving(false);
    if (!result.ok) return toast.error(result.error);
    onSaved(patch);
    setEditing(false);
    toast.success(`${title} saved. Riavelon will use it from the next assignment.`);
  };

  return (
    <section id={id} className="glass scroll-mt-24 rounded-[var(--radius-xl)]">
      <header className="flex items-start justify-between gap-4 border-b border-border px-6 py-5">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-aurora-soft text-primary ring-1 ring-white/10 [&_svg]:size-4">{icon}</span>
          <div>
            <h2 className="text-[17px] font-semibold tracking-tight">{title}</h2>
            <p className="mt-0.5 text-[13px] text-fg-muted">{description}</p>
          </div>
        </div>
        {canEdit && !editing && (
          <Button size="sm" variant="ghost" onClick={start}>
            <Pencil /> Edit
          </Button>
        )}
      </header>
      <div className="px-6 py-5">
        {editing ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            {edit(draft, (patch) => setDraft((d) => ({ ...d, ...patch })))}
            <div className="mt-6 flex justify-end gap-2 border-t border-border pt-4">
              <Button variant="ghost" onClick={() => setEditing(false)} disabled={saving}>Cancel</Button>
              <Button variant="primary" onClick={save} loading={saving}>Save section</Button>
            </div>
          </motion.div>
        ) : (
          view
        )}
      </div>
    </section>
  );
}

export function Entry({ label, children, empty = "Not filled in yet" }: { label: string; children?: React.ReactNode; empty?: string }) {
  const isEmpty = children === undefined || children === null || children === "" || (Array.isArray(children) && children.length === 0);
  return (
    <div>
      <dt className="label-mono mb-1.5">{label}</dt>
      <dd className="text-[14px] leading-relaxed whitespace-pre-line text-fg">{isEmpty ? <span className="text-fg-subtle italic">{empty}</span> : children}</dd>
    </div>
  );
}

export function Chips({ items, prefix = "" }: { items: string[]; prefix?: string }) {
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <span key={item} className="rounded-lg border border-border bg-white/[0.03] px-2.5 py-1 text-[13px]">{prefix}{item}</span>
      ))}
    </div>
  );
}
