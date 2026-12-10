import type { Metadata } from "next";
import { AssignmentBoard } from "@/components/assignments/assignment-board";
import { AssignButton } from "@/components/assignments/assign-button";
import { LiveRefresh } from "@/components/shell/live-refresh";
import { Page, PageHeader } from "@/components/ui";
import { listBoard } from "@/features/assignments/queries";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Assignments" };

export default async function AssignmentsPage() {
  const { workspace } = await requireWorkspace();
  const cards = await listBoard(workspace.id);
  const active = cards.some((c) => c.working || c.status === "todo");
  return (
    <Page wide>
      <PageHeader eyebrow="Work" title="Assignments" description="Everything you've handed over, from queued to done. Open one to see the brief, the work log and the deliverables." actions={<AssignButton />} />
      <AssignmentBoard cards={cards} />
      <LiveRefresh active={active} />
    </Page>
  );
}
