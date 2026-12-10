import { runAssignment as run } from "@riavelon/core/ai";
import type { JobMeta, JobPayload, JOBS } from "@riavelon/core/queue";

export function runAssignment(data: JobPayload<typeof JOBS.assignmentRun>, signal: AbortSignal, meta: JobMeta) {
  return run(data, signal, meta);
}
