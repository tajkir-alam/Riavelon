import type { AssignmentStatus, AssignmentType, Responsibility } from "@riavelon/core/db/schema";
import type { ResponsibilitySchedule } from "@riavelon/core/domain";

export type ResponsibilityRunDTO = { id: string; number: number; title: string; status: AssignmentStatus; createdAt: string };

export type ResponsibilityDTO = {
  id: string;
  name: string;
  type: AssignmentType;
  instruction: string;
  schedule: ResponsibilitySchedule;
  enabled: boolean;
  nextRunAt: string | null;
  lastRunAt: string | null;
  lastAssignmentId: string | null;
  runCount: number;
  runs: ResponsibilityRunDTO[];
};

export type ResponsibilityDraft = Pick<ResponsibilityDTO, "name" | "type" | "instruction" | "schedule" | "enabled"> & { id?: string };

export function toResponsibilityDTO(row: Responsibility, runs: { id: string; number: number; title: string; status: AssignmentStatus; createdAt: Date }[] = []): ResponsibilityDTO {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    instruction: row.instruction,
    schedule: row.schedule,
    enabled: row.enabled,
    nextRunAt: row.nextRunAt?.toISOString() ?? null,
    lastRunAt: row.lastRunAt?.toISOString() ?? null,
    lastAssignmentId: row.lastAssignmentId,
    runCount: row.runCount,
    runs: runs.map((r) => ({ id: r.id, number: r.number, title: r.title, status: r.status, createdAt: r.createdAt.toISOString() })),
  };
}
