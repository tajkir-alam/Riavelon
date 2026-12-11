import { z } from "zod";

const bool = z.enum(["on", "off", "true", "false", "1", "0"]).transform((v) => v === "on" || v === "true" || v === "1");

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  APP_URL: z.url().default("http://localhost:3000"),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
  /** Comma-separated emails that become super admins when they sign up. */
  RIAVELON_SUPER_ADMINS: z
    .string()
    .default("")
    .transform((v) => v.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)),
  DATABASE_URL: z.string().min(1),
  STORAGE_DRIVER: z.enum(["s3", "cloudinary", "local"]).default("local"),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default("us-east-1"),
  S3_BUCKET: z.string().default("riavelon-media"),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_FORCE_PATH_STYLE: bool.default(true),
  S3_PUBLIC_ENDPOINT: z.string().optional(),
  LOCAL_STORAGE_DIR: z.string().default("./storage"),
  /** From the Cloudinary dashboard (Settings → API Keys). */
  CLOUDINARY_CLOUD_NAME: z.string().trim().optional(),
  CLOUDINARY_API_KEY: z.string().trim().optional(),
  CLOUDINARY_API_SECRET: z.string().trim().optional(),
  /** Root folder in the Cloudinary media library. Use a different one per environment (riavelon-dev, riavelon). */
  CLOUDINARY_FOLDER: z.string().regex(/^[\w-]+$/, "CLOUDINARY_FOLDER may only use letters, numbers, - and _").default("riavelon"),
  /** Largest file per kind, in MB. Defaults match Cloudinary's free tier; raise them for S3. Applies to uploads, renders, stock and AI images. */
  MAX_IMAGE_UPLOAD_MB: z.coerce.number().positive().max(5000).default(10),
  MAX_VIDEO_UPLOAD_MB: z.coerce.number().positive().max(5000).default(100),
  MAX_AUDIO_UPLOAD_MB: z.coerce.number().positive().max(5000).default(100),
  RIAVELON_PLATFORM_AI: bool.default(false),
  ANTHROPIC_API_KEY: z.string().optional(),
  /** Optional second provider. Workspaces can add their own Gemini key and switch to it in Settings → Tools. */
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().trim().min(1).default("gemini-3.5-flash-lite"),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  EMAIL_FROM: z.string().default("Riavelon <riavelon@localhost>"),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(32).default(4),
  RENDER_BASE_URL: z.string().default("http://localhost:3000"),
  LOG_LEVEL: z.enum(["trace", "debug", "info", "warn", "error", "fatal"]).default("info"),
}).refine((e) => e.STORAGE_DRIVER !== "cloudinary" || Boolean(e.CLOUDINARY_CLOUD_NAME && e.CLOUDINARY_API_KEY && e.CLOUDINARY_API_SECRET), {
  path: ["STORAGE_DRIVER"],
  message: "STORAGE_DRIVER=cloudinary needs CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET",
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | undefined;

export function env(): Env {
  if (cached) return cached;
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}
