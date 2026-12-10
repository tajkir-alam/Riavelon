import type { Metadata } from "next";
import { getEmployee } from "@riavelon/core/settings";
import { EmployeeForm } from "@/components/settings/employee-form";
import { canManage, requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Employee · Settings" };

export default async function EmployeeSettingsPage() {
  const { workspace, role } = await requireWorkspace();
  const employee = await getEmployee(workspace.id);
  return <EmployeeForm initial={employee} canEdit={canManage(role)} />;
}
