import { PgBoss, type SendOptions } from "pg-boss";
import { z } from "zod";
import { env } from "./env";

export const JOBS = {
  assignmentRun: "assignment-run",
  postPublish: "post-publish",
  designRender: "design-render",
  videoRender: "video-render",
  reportGenerate: "report-generate",
  schedulerTick: "scheduler-tick",
} as const;

export type JobName = (typeof JOBS)[keyof typeof JOBS];

export const JobPayloads = {
  [JOBS.assignmentRun]: z.object({
    workspaceId: z.string(),
    assignmentId: z.string(),
    reason: z.enum(["start", "answer", "revision", "retry"]),
  }),
  [JOBS.postPublish]: z.object({ workspaceId: z.string(), postId: z.string() }),
  [JOBS.designRender]: z.object({ workspaceId: z.string(), designId: z.string() }),
  [JOBS.videoRender]: z.object({ workspaceId: z.string(), videoId: z.string() }),
  [JOBS.reportGenerate]: z.object({ workspaceId: z.string(), period: z.enum(["daily", "weekly"]) }),
  [JOBS.schedulerTick]: z.object({}).passthrough(),
} satisfies Record<JobName, z.ZodType>;

export type JobPayload<N extends JobName> = z.infer<(typeof JobPayloads)[N]>;

/** `final` is true on the last attempt pg-boss will make. */
export type JobMeta = { attempt: number; final: boolean };

export const QUEUE_CONFIG: Record<JobName, { retryLimit: number; retryDelay: number; expireInSeconds: number }> = {
  [JOBS.assignmentRun]: { retryLimit: 2, retryDelay: 30, expireInSeconds: 60 * 40 },
  [JOBS.postPublish]: { retryLimit: 3, retryDelay: 60, expireInSeconds: 60 * 10 },
  [JOBS.designRender]: { retryLimit: 2, retryDelay: 15, expireInSeconds: 60 * 5 },
  [JOBS.videoRender]: { retryLimit: 1, retryDelay: 30, expireInSeconds: 60 * 45 },
  [JOBS.reportGenerate]: { retryLimit: 2, retryDelay: 60, expireInSeconds: 60 * 10 },
  [JOBS.schedulerTick]: { retryLimit: 0, retryDelay: 0, expireInSeconds: 60 },
};

const globalForBoss = globalThis as unknown as { __riavelonBoss?: Promise<PgBoss>; __riavelonBossRole?: "producer" | "worker" };

/** Web processes only produce jobs; the worker also supervises queues and runs cron. */
export function configureQueueRole(role: "producer" | "worker") {
  globalForBoss.__riavelonBossRole = role;
}

export function getBoss(): Promise<PgBoss> {
  globalForBoss.__riavelonBoss ??= (async () => {
    const worker = globalForBoss.__riavelonBossRole === "worker";
    const boss = new PgBoss({
      connectionString: env().DATABASE_URL,
      ssl: process.env.DATABASE_SSL === "require" ? { rejectUnauthorized: false } : undefined,
      schema: "pgboss",
      max: worker ? 8 : 3,
      supervise: worker,
      schedule: worker,
    });
    boss.on("error", (err) => console.error("[queue]", err));
    await boss.start();
    for (const [name, config] of Object.entries(QUEUE_CONFIG)) {
      if (!(await boss.getQueue(name))) await boss.createQueue(name, { ...config, retryBackoff: true });
    }
    return boss;
  })();
  return globalForBoss.__riavelonBoss;
}

export async function stopQueue() {
  if (!globalForBoss.__riavelonBoss) return;
  const boss = await globalForBoss.__riavelonBoss;
  await boss.stop({ graceful: true, timeout: 30_000 });
  globalForBoss.__riavelonBoss = undefined;
}

export async function enqueue<N extends JobName>(name: N, data: JobPayload<N>, options: SendOptions = {}) {
  const payload = JobPayloads[name].parse(data);
  const boss = await getBoss();
  return boss.send(name, payload as object, options);
}
