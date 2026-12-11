import { generateReport as generate } from "@riavelon/core/ai";
import { logger } from "@riavelon/core/logger";
import type { JobPayload, JOBS } from "@riavelon/core/queue";
import { hasReportSince } from "@riavelon/core/repos/inbox";
import { zonedParts, zonedTimeToUtc } from "@riavelon/core/schedule";
import { getEmployee } from "@riavelon/core/settings";

/** At most one report per workspace-local day, so duplicate or retried jobs never call the AI again. */
export async function generateReport(data: JobPayload<typeof JOBS.reportGenerate>, signal: AbortSignal) {
  const { timezone } = await getEmployee(data.workspaceId);
  const local = zonedParts(new Date(), timezone);
  if (await hasReportSince(data.workspaceId, zonedTimeToUtc(local.year, local.month, local.day, 0, 0, timezone))) {
    logger.info({ workspaceId: data.workspaceId, period: data.period }, "report skipped: already sent today");
    return;
  }
  return generate(data.workspaceId, data.period, signal);
}
