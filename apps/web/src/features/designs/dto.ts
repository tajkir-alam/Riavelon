import type { DesignDocument } from "@riavelon/core/design";
import type { Design } from "@riavelon/core/db/schema";

export type AssignmentRef = { id: string; number: number; title: string };

export type DesignDTO = {
  id: string;
  name: string;
  preset: string;
  width: number;
  height: number;
  createdBy: Design["createdBy"];
  assignment: AssignmentRef | null;
  /** Latest worker render when it is up to date with the document; otherwise previews render live. */
  renderUrl: string | null;
  renderAssetId: string | null;
  document: DesignDocument;
  updatedAt: string;
};

/** The worker bumps updatedAt when it stores the render, so allow a small gap. */
export function isRenderFresh(design: Pick<Design, "renderAssetId" | "renderedAt" | "updatedAt">) {
  return Boolean(design.renderAssetId && design.renderedAt && design.renderedAt.getTime() >= design.updatedAt.getTime() - 5000);
}

export function toDesignDTO(design: Design, assignment: AssignmentRef | null = null): DesignDTO {
  const fresh = isRenderFresh(design);
  return {
    id: design.id,
    name: design.name,
    preset: design.preset,
    width: design.document.width,
    height: design.document.height,
    createdBy: design.createdBy,
    assignment,
    renderUrl: fresh ? `/api/assets/${design.renderAssetId}` : null,
    renderAssetId: design.renderAssetId,
    document: design.document,
    updatedAt: design.updatedAt.toISOString(),
  };
}

/** Gallery cards skip the document when a fresh render exists, keeping the page light. */
export type DesignCardDTO = Omit<DesignDTO, "document"> & { document: DesignDocument | null };

export function toDesignCardDTO(design: Design, assignment: AssignmentRef | null = null): DesignCardDTO {
  const dto = toDesignDTO(design, assignment);
  return { ...dto, document: dto.renderUrl ? null : dto.document };
}
