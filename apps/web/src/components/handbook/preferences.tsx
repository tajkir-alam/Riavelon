"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, GraduationCap, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, EmptyState, Input } from "@/components/ui";
import { addOwnerPreference, editPreference, removePreference } from "@/features/handbook/actions";

export type PreferenceDTO = { id: string; content: string; source: "owner" | "riavelon"; assignmentId: string | null; createdAt: string };

const when = (iso: string) => new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

function Row({ pref, canEdit, employeeName, onChange, onRemove }: { pref: PreferenceDTO; canEdit: boolean; employeeName: string; onChange: (content: string) => void; onRemove: () => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(pref.content);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (draft.trim() === pref.content) return setEditing(false);
    setBusy(true);
    const result = await editPreference({ id: pref.id, content: draft });
    setBusy(false);
    if (!result.ok) return toast.error(result.error);
    onChange(draft.trim());
    setEditing(false);
  };

  return (
    <motion.li layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="group flex items-start gap-3 rounded-2xl border border-border bg-white/[0.02] px-4 py-3">
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-aurora-soft text-primary ring-1 ring-white/10">
        <GraduationCap className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
            className="flex items-center gap-2"
          >
            <Input value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus maxLength={300} className="h-9" />
            <Button type="submit" size="icon-sm" variant="primary" loading={busy} aria-label="Save"><Check /></Button>
            <Button type="button" size="icon-sm" variant="ghost" onClick={() => setEditing(false)} aria-label="Cancel"><X /></Button>
          </form>
        ) : (
          <p className="text-[14px] leading-relaxed">{pref.content}</p>
        )}
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-fg-subtle">
          <Badge tone={pref.source === "riavelon" ? "primary" : "neutral"}>{pref.source === "riavelon" ? `Learned by ${employeeName}` : "Added by you"}</Badge>
          <span>{when(pref.createdAt)}</span>
          {pref.assignmentId && (
            <Link href={`/assignments/${pref.assignmentId}`} className="text-accent hover:underline">From an assignment</Link>
          )}
        </div>
      </div>
      {canEdit && !editing && (
        <div className="flex gap-1 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
          <Button size="icon-sm" variant="ghost" aria-label="Edit" onClick={() => { setDraft(pref.content); setEditing(true); }}><Pencil /></Button>
          <Button size="icon-sm" variant="ghost" aria-label="Delete" onClick={onRemove}><Trash2 /></Button>
        </div>
      )}
    </motion.li>
  );
}

export function LearnedPreferences({ initial, canEdit, employeeName }: { initial: PreferenceDTO[]; canEdit: boolean; employeeName: string }) {
  const [items, setItems] = useState(initial);
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setAdding(true);
    const result = await addOwnerPreference({ content: draft });
    setAdding(false);
    if (!result.ok) return toast.error(result.error);
    setItems((list) => [result.data as PreferenceDTO, ...list]);
    setDraft("");
  };

  const remove = async (id: string) => {
    const previous = items;
    setItems((list) => list.filter((p) => p.id !== id));
    const result = await removePreference({ id });
    if (!result.ok) {
      setItems(previous);
      toast.error(result.error);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {canEdit && (
        <form onSubmit={add} className="flex gap-2">
          <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={`Teach ${employeeName} something, e.g. “Always reply to comments in English”`} maxLength={300} />
          <Button type="submit" variant="secondary" loading={adding} disabled={!draft.trim()}><Plus /> Add</Button>
        </form>
      )}
      {items.length === 0 ? (
        <EmptyState icon={<GraduationCap />} title="Nothing learned yet" description={`When you request changes, ${employeeName} saves lasting lessons here so the same feedback is never needed twice.`} />
      ) : (
        <ul className="flex flex-col gap-2">
          <AnimatePresence initial={false}>
            {items.map((pref) => (
              <Row
                key={pref.id}
                pref={pref}
                canEdit={canEdit}
                employeeName={employeeName}
                onChange={(content) => setItems((list) => list.map((p) => (p.id === pref.id ? { ...p, content } : p)))}
                onRemove={() => remove(pref.id)}
              />
            ))}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}
