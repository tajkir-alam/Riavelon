import type { Metadata } from "next";
import { listDesigns } from "@riavelon/core/repos/designs";
import { StudioGallery } from "@/components/design/studio-gallery";
import { Page } from "@/components/ui";
import { toDesignCardDTO } from "@/features/designs/dto";
import { getAssignmentRefs, getBrandKit } from "@/features/designs/queries";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Design Studio" };

export default async function StudioPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const { workspace } = await requireWorkspace();
  const [rows, kit, params] = await Promise.all([listDesigns(workspace.id), getBrandKit(workspace.id), searchParams]);
  const assignments = await getAssignmentRefs(workspace.id, rows.map((row) => row.assignmentId));
  const designs = rows.map((row) => toDesignCardDTO(row, row.assignmentId ? (assignments.get(row.assignmentId) ?? null) : null));
  return (
    <Page wide>
      <StudioGallery designs={designs} kit={kit} openNew={params.new === "1"} />
    </Page>
  );
}
