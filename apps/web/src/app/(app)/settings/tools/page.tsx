import type { Metadata } from "next";
import { getEmployee } from "@riavelon/core/settings";
import { ToolsForm } from "@/components/settings/tools-form";
import { getToolsView } from "@/features/settings/queries";
import { canManage, requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Tools · Settings" };

export default async function ToolsSettingsPage() {
  const { workspace, role } = await requireWorkspace();
  const [view, employee] = await Promise.all([getToolsView(workspace.id), getEmployee(workspace.id)]);
  return <ToolsForm view={view} canEdit={canManage(role)} employeeName={employee.name} />;
}
