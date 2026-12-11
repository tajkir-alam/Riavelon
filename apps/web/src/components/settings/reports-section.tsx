"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { saveReportPrefs } from "@/features/settings/actions";
import { SettingsSection } from "./settings-section";

type Prefs = { daily: boolean; weekly: boolean };

const ROWS: { key: keyof Prefs; title: string; hint: string }[] = [
  { key: "daily", title: "End-of-day report", hint: "Monday to Thursday, once after the shift ends." },
  { key: "weekly", title: "Weekly report", hint: "Fridays after the shift, in place of that day's report. With it off, Friday gets an end-of-day report." },
];

export function ReportsSection({ initial, employeeName, canEdit }: { initial: Prefs; employeeName: string; canEdit: boolean }) {
  const [prefs, setPrefs] = useState(initial);

  const toggle = async (key: keyof Prefs, checked: boolean) => {
    const next = { ...prefs, [key]: checked };
    setPrefs(next);
    const result = await saveReportPrefs(next);
    if (!result.ok) {
      setPrefs(prefs);
      return toast.error(result.error);
    }
    toast.success(checked ? "Report switched on." : "Report switched off.");
  };

  return (
    <SettingsSection title="Reports" description={`${employeeName} sends one report per working day to your inbox and to owners and admins by email.`}>
      <div className="flex flex-col gap-2">
        {ROWS.map((row) => (
          <label key={row.key} className="flex items-center justify-between gap-4 rounded-xl border border-border px-4 py-3">
            <span className="min-w-0">
              <span className="block text-sm font-medium">{row.title}</span>
              <span className="block text-xs text-fg-muted">{row.hint}</span>
            </span>
            <Switch checked={prefs[row.key]} onCheckedChange={(c) => toggle(row.key, c)} disabled={!canEdit} />
          </label>
        ))}
      </div>
    </SettingsSection>
  );
}
