import type { Metadata } from "next";
import { getHandbook } from "@riavelon/core/repos/handbook";
import { listResponsibilities, listResponsibilityRuns } from "@riavelon/core/repos/responsibilities";
import { getEmployee } from "@riavelon/core/settings";
import { ResponsibilitiesBoard } from "@/components/responsibilities/responsibilities-board";
import { Page, PageHeader } from "@/components/ui";
import { toResponsibilityDTO } from "@/features/responsibilities/dto";
import { responsibilityPresets } from "@/features/responsibilities/presets";
import { canManage, requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Responsibilities" };

export default async function ResponsibilitiesPage() {
  const { workspace, role } = await requireWorkspace();
  const [rows, runs, employee, handbook] = await Promise.all([
    listResponsibilities(workspace.id),
    listResponsibilityRuns(workspace.id),
    getEmployee(workspace.id),
    getHandbook(workspace.id),
  ]);

  return (
    <Page>
      <PageHeader
        eyebrow="Management"
        title="Responsibilities"
        description={`${employee.name}'s job description: the recurring work done without being asked. Every run becomes an assignment that flows through Review.`}
      />
      <ResponsibilitiesBoard
        items={rows.map((row) => toResponsibilityDTO(row, runs.get(row.id)))}
        presets={responsibilityPresets(handbook.postsPerWeek)}
        timezone={employee.timezone}
        employeeName={employee.name}
        canManage={canManage(role)}
      />
    </Page>
  );
}
