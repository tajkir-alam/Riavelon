import type { Metadata } from "next";
import { getHandbook, listPreferences } from "@riavelon/core/repos/handbook";
import { getEmployee } from "@riavelon/core/settings";
import { HandbookView } from "@/components/handbook/handbook-view";
import { Page, PageHeader } from "@/components/ui";
import { toDraft } from "@/features/handbook/schema";
import { canManage, requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Handbook" };

export default async function HandbookPage() {
  const { workspace, role } = await requireWorkspace();
  const [handbook, preferences, employee] = await Promise.all([getHandbook(workspace.id), listPreferences(workspace.id), getEmployee(workspace.id)]);
  return (
    <Page>
      <PageHeader
        eyebrow="Management"
        title="Handbook"
        description={`Everything ${employee.name} knows about the business. Every assignment starts by reading this, so keep it current.`}
      />
      <HandbookView
        initial={toDraft(handbook)}
        summary={handbook.summary}
        preferences={preferences.map((p) => ({ id: p.id, content: p.content, source: p.source, assignmentId: p.assignmentId, createdAt: p.createdAt.toISOString() }))}
        canEdit={canManage(role)}
        employee={{ name: employee.name, hue: employee.hue }}
        updatedAt={handbook.updatedAt.toISOString()}
      />
    </Page>
  );
}
