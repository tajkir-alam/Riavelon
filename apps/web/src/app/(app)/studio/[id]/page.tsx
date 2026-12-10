import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDesign } from "@riavelon/core/repos/designs";
import { DesignEditor } from "@/components/design/editor/design-editor";
import { toDesignDTO } from "@/features/designs/dto";
import { getAssignmentRefs, getBrandKit } from "@/features/designs/queries";
import { requireWorkspace } from "@/server/session";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ id }, { workspace }] = await Promise.all([params, requireWorkspace()]);
  const design = await getDesign(workspace.id, id);
  return { title: design ? `${design.name} · Design Studio` : "Design Studio" };
}

export default async function DesignPage({ params }: Props) {
  const [{ id }, { workspace }] = await Promise.all([params, requireWorkspace()]);
  const design = await getDesign(workspace.id, id);
  if (!design) notFound();
  const [kit, assignments] = await Promise.all([getBrandKit(workspace.id), getAssignmentRefs(workspace.id, [design.assignmentId])]);
  return <DesignEditor key={design.id} design={toDesignDTO(design, design.assignmentId ? (assignments.get(design.assignmentId) ?? null) : null)} kit={kit} />;
}
