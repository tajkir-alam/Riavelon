import type { Metadata } from "next";
import { getEmployee, getSetting } from "@riavelon/core/settings";
import { EmployeeForm } from "@/components/settings/employee-form";
import { canManage, requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Employee · Settings" };

export default async function EmployeeSettingsPage() {
  const { workspace, role } = await requireWorkspace();
  const [employee, reports] = await Promise.all([getEmployee(workspace.id), getSetting(workspace.id, "reports")]);
  return <EmployeeForm initial={employee} reports={{ daily: reports.daily !== false, weekly: reports.weekly !== false }} canEdit={canManage(role)} />;
}
