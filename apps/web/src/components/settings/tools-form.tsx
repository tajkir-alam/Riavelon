"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, ExternalLink, KeyRound, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Field, Input, PasswordInput, Progress } from "@/components/ui";
import { Switch } from "@/components/ui/switch";
import { saveToolKey, saveToolPreferences, testToolKey } from "@/features/settings/actions";
import type { KeyStatus, ToolsView } from "@/features/settings/queries";
import { formatUsd } from "@/lib/utils";
import { ReadOnlyNotice, SettingsSection } from "./settings-section";

type KeyField = "anthropicKey" | "pexelsKey" | "openaiKey";

function KeyEditor({ field, status, placeholder, canEdit, fallback }: { field: KeyField; status: KeyStatus; placeholder: string; canEdit: boolean; fallback?: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(!status.set);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState<"save" | "test" | "remove" | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("save");
    const result = await saveToolKey({ field, value });
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    toast.success("Key verified and saved. It's encrypted at rest.");
    setValue("");
    setEditing(false);
    router.refresh();
  };

  const test = async () => {
    setBusy("test");
    const result = await testToolKey({ field });
    setBusy(null);
    if (result.ok) toast.success("The key works.");
    else toast.error(result.error);
  };

  const remove = async () => {
    setBusy("remove");
    const result = await saveToolKey({ field, value: null });
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    toast.success("Key removed.");
    setEditing(true);
    router.refresh();
  };

  if (status.set && !editing) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-success/25 bg-success/[0.05] px-3.5 py-2.5">
        <CheckCircle2 className="size-4 text-success" />
        <span className="font-mono text-[13px]">{status.masked}</span>
        <Badge tone="success">Connected</Badge>
        <div className="ml-auto flex gap-1.5">
          <Button size="xs" variant="ghost" onClick={test} loading={busy === "test"}>Test</Button>
          {canEdit && (
            <>
              <Button size="xs" variant="ghost" onClick={() => setEditing(true)}>Replace</Button>
              <Button size="xs" variant="ghost" onClick={remove} loading={busy === "remove"} className="text-danger hover:text-danger">Remove</Button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <KeyRound className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle" />
          <PasswordInput autoComplete="off" spellCheck={false} value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} className="pl-9 font-mono" disabled={!canEdit} />
        </div>
        <Button type="submit" variant="primary" loading={busy === "save"} disabled={!canEdit || value.trim().length < 8}>Verify & save</Button>
        {status.set && <Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}
      </div>
      {fallback && <p className="flex items-center gap-1.5 text-xs text-accent"><ShieldCheck className="size-3.5" /> {fallback}</p>}
    </form>
  );
}

function Help({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
      {children} <ExternalLink className="size-3" />
    </a>
  );
}

export function ToolsForm({ view, canEdit, employeeName }: { view: ToolsView; canEdit: boolean; employeeName: string }) {
  const [prefs, setPrefs] = useState({ monthlyBudgetUsd: view.monthlyBudgetUsd, webResearch: view.webResearch, imageGeneration: view.imageGeneration });
  const [saving, setSaving] = useState(false);
  const dirty = prefs.monthlyBudgetUsd !== view.monthlyBudgetUsd || prefs.webResearch !== view.webResearch || prefs.imageGeneration !== view.imageGeneration;
  const used = prefs.monthlyBudgetUsd > 0 ? (view.spentThisMonth / prefs.monthlyBudgetUsd) * 100 : 0;

  const savePrefs = async (next = prefs) => {
    setSaving(true);
    const result = await saveToolPreferences({ ...next, monthlyBudgetUsd: Number.isFinite(next.monthlyBudgetUsd) ? next.monthlyBudgetUsd : 0 });
    setSaving(false);
    if (!result.ok) return toast.error(result.error);
    toast.success("Saved.");
  };

  const toggle = (key: "webResearch" | "imageGeneration", checked: boolean) => {
    const next = { ...prefs, [key]: checked };
    setPrefs(next);
    savePrefs(next);
  };

  return (
    <div className="flex flex-col gap-6">
      {!canEdit && <ReadOnlyNotice>Only owners and admins can change tools and keys.</ReadOnlyNotice>}

      <SettingsSection
        title="Claude (required)"
        description={
          <>
            {employeeName} thinks, writes and plans with Claude Opus 5.5. Create a key in the <Help href="https://platform.claude.com/settings/keys">Claude Console</Help>.
          </>
        }
      >
        <KeyEditor
          field="anthropicKey"
          status={view.anthropic}
          placeholder="sk-ant-…"
          canEdit={canEdit}
          fallback={view.platformAi && !view.anthropic.set ? "The platform's shared key is in use. Add your own to bill usage to your account." : undefined}
        />
      </SettingsSection>

      <SettingsSection title="Monthly budget" description={`${employeeName} pauses work and tells you when this month's AI and tool spend reaches the budget. Set 0 for no limit.`}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Budget" className="w-40">
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-fg-subtle">$</span>
                <Input type="number" min={0} step={5} value={Number.isFinite(prefs.monthlyBudgetUsd) ? prefs.monthlyBudgetUsd : ""} onChange={(e) => setPrefs((p) => ({ ...p, monthlyBudgetUsd: e.target.valueAsNumber }))} className="pl-7" disabled={!canEdit} />
              </div>
            </Field>
            {canEdit && dirty && prefs.monthlyBudgetUsd !== view.monthlyBudgetUsd && <Button variant="primary" onClick={() => savePrefs()} loading={saving}>Save budget</Button>}
          </div>
          <div>
            <div className="mb-2 flex items-baseline justify-between text-[13px]">
              <span className="text-fg-muted">Spent this month</span>
              <span className="font-mono">
                <span className="text-fg">{formatUsd(view.spentThisMonth)}</span>
                {prefs.monthlyBudgetUsd > 0 && <span className="text-fg-subtle"> / {formatUsd(prefs.monthlyBudgetUsd)}</span>}
              </span>
            </div>
            <Progress value={used} className={used >= 90 ? "[&>div]:bg-danger" : used >= 70 ? "[&>div]:bg-warning" : undefined} />
          </div>
        </div>
      </SettingsSection>

      <SettingsSection
        title="Stock photos & videos"
        description={
          <>
            Free stock media from Pexels for posts, designs and reels. Get a free key at <Help href="https://www.pexels.com/api/">pexels.com/api</Help>.
          </>
        }
      >
        <KeyEditor field="pexelsKey" status={view.pexels} placeholder="Pexels API key" canEdit={canEdit} />
      </SettingsSection>

      <SettingsSection
        title="Image generation"
        description={
          <>
            Optional. Lets {employeeName} create original illustrations and backgrounds with OpenAI (about $0.06 per image, counted in the budget). Keys at <Help href="https://platform.openai.com/api-keys">platform.openai.com</Help>.
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <KeyEditor field="openaiKey" status={view.openai} placeholder="sk-…" canEdit={canEdit} />
          <label className="flex items-center justify-between gap-4 rounded-xl border border-border px-4 py-3">
            <span>
              <span className="block text-sm font-medium">Allow AI-generated images</span>
              <span className="block text-xs text-fg-muted">{employeeName} never generates images of real people or your actual products.</span>
            </span>
            <Switch checked={prefs.imageGeneration} onCheckedChange={(c) => toggle("imageGeneration", c)} disabled={!canEdit} />
          </label>
        </div>
      </SettingsSection>

      <SettingsSection title="Web research" description={`Lets ${employeeName} search the web for trends, competitors and fact checks (about $0.01 per search).`}>
        <label className="flex items-center justify-between gap-4 rounded-xl border border-border px-4 py-3">
          <span className="text-sm font-medium">Allow web search</span>
          <Switch checked={prefs.webResearch} onCheckedChange={(c) => toggle("webResearch", c)} disabled={!canEdit} />
        </label>
      </SettingsSection>
    </div>
  );
}
