import { generateReport as generate } from "@riavelon/core/ai";
import type { JobPayload, JOBS } from "@riavelon/core/queue";

export function generateReport(data: JobPayload<typeof JOBS.reportGenerate>, signal: AbortSignal) {
  return generate(data.workspaceId, data.period, signal);
}
