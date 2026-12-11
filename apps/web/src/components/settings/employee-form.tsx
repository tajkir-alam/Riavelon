"use client";

import { useState } from "react";
import { toast } from "sonner";
import type { EmployeeProfile } from "@riavelon/core/domain";
import { Button, Field, Input } from "@/components/ui";
import { saveEmployee } from "@/features/settings/actions";
import { formatUsd } from "@/lib/utils";
import { HuePicker, ShiftFields, TrustPicker } from "./employee-fields";
import { ReportsSection } from "./reports-section";
import { ReadOnlyNotice, SettingsSection } from "./settings-section";

function NumberInput({ value, onChange, min, max, suffix }: { value: number; onChange: (n: number) => void; min: number; max: number; suffix?: string }) {
  return (
    <div className="relative">
      <Input type="number" inputMode="numeric" value={Number.isFinite(value) ? value : ""} min={min} max={max} onChange={(e) => onChange(e.target.valueAsNumber)} className={suffix ? "pr-12" : undefined} />
      {suffix && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-fg-subtle">{suffix}</span>}
    </div>
  );
}

export function EmployeeForm({ initial, reports, canEdit }: { initial: EmployeeProfile; reports: { daily: boolean; weekly: boolean }; canEdit: boolean }) {
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(value) !== JSON.stringify(saved);
  const set = (patch: Partial<EmployeeProfile>) => setValue((v) => ({ ...v, ...patch }));

  const save = async () => {
    setSaving(true);
    const result = await saveEmployee(value);
    setSaving(false);
    if (!result.ok) return toast.error(result.error);
    setSaved(value);
    toast.success(`${value.name}'s profile saved.`);
  };

  const hoursPerMonth = ((Number(value.workEnd.slice(0, 2)) * 60 + Number(value.workEnd.slice(3))) - (Number(value.workStart.slice(0, 2)) * 60 + Number(value.workStart.slice(3)))) / 60 * 21.7;
  const hourly = hoursPerMonth > 0 ? value.monthlySalary / hoursPerMonth : 0;

  return (
    <div className="flex flex-col gap-6">
      {!canEdit && <ReadOnlyNotice>Only owners and admins can change the employee profile.</ReadOnlyNotice>}
      <fieldset disabled={!canEdit} className="flex flex-col gap-6">
        <SettingsSection title="Identity" description="How your employee appears across the workspace.">
          <div className="flex flex-col gap-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Name">
                <Input value={value.name} onChange={(e) => set({ name: e.target.value })} maxLength={40} />
              </Field>
              <Field label="Job title">
                <Input value={value.role} onChange={(e) => set({ role: e.target.value })} maxLength={80} />
              </Field>
            </div>
            <HuePicker value={value.hue} onChange={(hue) => set({ hue })} name={value.name} />
          </div>
        </SettingsSection>

        <SettingsSection title="Trust level" description={`How much ${value.name} can do without your sign-off.`}>
          <TrustPicker value={value.trust} onChange={(trust) => set({ trust })} />
        </SettingsSection>

        <SettingsSection title="Working hours" description="Recurring responsibilities, posting times and the end-of-day report follow this shift.">
          <ShiftFields value={value} onChange={set} />
        </SettingsSection>

        <ReportsSection initial={reports} employeeName={saved.name} canEdit={canEdit} />

        <SettingsSection title="Cost benchmark" description="Used on the Performance page to compare AI cost with what a human hire would cost for the same output.">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Monthly salary of a comparable hire" hint={hourly ? `≈ ${formatUsd(hourly)} per working hour` : undefined}>
              <NumberInput value={value.monthlySalary} onChange={(monthlySalary) => set({ monthlySalary })} min={0} max={1_000_000} suffix="USD" />
            </Field>
            <div />
            <Field label="Time a junior needs per post">
              <NumberInput value={value.minutesPerPost} onChange={(minutesPerPost) => set({ minutesPerPost })} min={1} max={600} suffix="min" />
            </Field>
            <Field label="Per design">
              <NumberInput value={value.minutesPerDesign} onChange={(minutesPerDesign) => set({ minutesPerDesign })} min={1} max={600} suffix="min" />
            </Field>
            <Field label="Per video">
              <NumberInput value={value.minutesPerVideo} onChange={(minutesPerVideo) => set({ minutesPerVideo })} min={1} max={2400} suffix="min" />
            </Field>
          </div>
        </SettingsSection>
      </fieldset>

      {canEdit && (
        <div className="sticky bottom-4 z-10 flex justify-end">
          <div className={dirty ? "glass-strong flex items-center gap-3 rounded-2xl p-2 pl-4 shadow-2xl transition" : "pointer-events-none opacity-0 transition"}>
            <span className="text-[13px] text-fg-muted">Unsaved changes</span>
            <Button variant="ghost" size="sm" onClick={() => setValue(saved)}>Discard</Button>
            <Button variant="primary" size="sm" onClick={save} loading={saving}>Save changes</Button>
          </div>
        </div>
      )}
    </div>
  );
}
