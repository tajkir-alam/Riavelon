process.env.RIAVELON_SERVICE ??= "worker";

import { runMigrations } from "@riavelon/core/db/migrate";
import { env } from "@riavelon/core/env";
import { logger } from "@riavelon/core/logger";
import { configureQueueRole, getBoss, JOBS, JobPayloads, QUEUE_CONFIG, stopQueue, type JobMeta, type JobName } from "@riavelon/core/queue";
import { storage } from "@riavelon/core/storage";
import { runAssignment } from "./jobs/assignment";
import { publishPost } from "./jobs/publish";
import { renderDesignJob } from "./jobs/render-design";
import { renderVideoJob } from "./jobs/render-video";
import { generateReport } from "./jobs/report";
import { schedulerTick } from "./jobs/scheduler";
import { closeBrowser } from "./render/browser";

type Handler<N extends JobName> = (data: ReturnType<(typeof JobPayloads)[N]["parse"]>, signal: AbortSignal, meta: JobMeta) => Promise<unknown>;

const HANDLERS: { [N in JobName]: { handler: Handler<N>; concurrency: number } } = {
  [JOBS.assignmentRun]: { handler: runAssignment, concurrency: env().WORKER_CONCURRENCY },
  [JOBS.postPublish]: { handler: publishPost, concurrency: 4 },
  [JOBS.designRender]: { handler: renderDesignJob, concurrency: 2 },
  [JOBS.videoRender]: { handler: renderVideoJob, concurrency: 1 },
  [JOBS.reportGenerate]: { handler: generateReport, concurrency: 2 },
  [JOBS.schedulerTick]: { handler: schedulerTick, concurrency: 1 },
};

async function main() {
  env();
  configureQueueRole("worker");
  if (process.env.MIGRATE_ON_START !== "off") await runMigrations();
  await storage().ensureReady();

  const boss = await getBoss();
  for (const [name, { handler, concurrency }] of Object.entries(HANDLERS) as [JobName, { handler: Handler<JobName>; concurrency: number }][]) {
    await boss.work(name, { localConcurrency: concurrency, pollingIntervalSeconds: 2 }, async (jobs) => {
      for (const job of jobs) {
        const started = Date.now();
        const log = logger.child({ job: name, jobId: job.id, attempt: job.retryCount });
        try {
          const data = JobPayloads[name].parse(job.data);
          await handler(data, job.signal, { attempt: job.retryCount, final: job.retryCount >= QUEUE_CONFIG[name].retryLimit });
          if (name !== JOBS.schedulerTick) log.info({ ms: Date.now() - started }, "job completed");
        } catch (error) {
          log.error({ err: error, ms: Date.now() - started }, "job failed");
          throw error;
        }
      }
    });
  }
  await boss.schedule(JOBS.schedulerTick, "* * * * *", {}, { tz: "UTC" });
  logger.info({ concurrency: env().WORKER_CONCURRENCY }, "Riavelon worker started");
}

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "worker shutting down");
  await stopQueue().catch((err) => logger.error({ err }, "queue stop failed"));
  await closeBrowser().catch(() => {});
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("unhandledRejection", (err) => logger.error({ err }, "unhandled rejection"));

main().catch((err) => {
  logger.fatal({ err }, "worker failed to start");
  process.exit(1);
});
