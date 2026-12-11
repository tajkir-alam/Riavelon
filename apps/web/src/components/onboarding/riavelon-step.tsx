"use client";

import type { EmployeeProfile } from "@riavelon/core/domain";
import { HuePicker, ShiftFields, TrustPicker } from "@/components/settings/employee-fields";
import { Field, Input } from "@/components/ui";

export function RiavelonStep({ value, onChange }: { value: EmployeeProfile; onChange: (patch: Partial<EmployeeProfile>) => void }) {
  return (
    <div className="flex flex-col gap-7">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <Field label="Name" hint="What your team will call me.">
          <Input value={value.name} onChange={(e) => onChange({ name: e.target.value })} maxLength={40} />
        </Field>
        <Field label="Job title">
          <Input value={value.role} onChange={(e) => onChange({ role: e.target.value })} maxLength={80} />
        </Field>
      </div>
      <HuePicker value={value.hue} onChange={(hue) => onChange({ hue })} name={value.name} />
      <ShiftFields value={value} onChange={onChange} />
      <Field label="How much freedom do I get?" hint="You can change this any time in Settings → Employee.">
        <TrustPicker value={value.trust} onChange={(trust) => onChange({ trust })} />
      </Field>
    </div>
  );
}
