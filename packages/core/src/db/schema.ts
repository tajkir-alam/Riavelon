import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { DesignDocument } from "../design/types";
import type { VideoProject } from "../video/types";
import type {
  AssignmentBrief,
  BrandColors,
  BrandFonts,
  BrandVoice,
  Deliverable,
  PlatformId,
  PostVariants,
  PublishResult,
  ResponsibilitySchedule,
} from "../domain";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => ts("created_at").notNull().defaultNow();
const updatedAt = () =>
  ts("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

/* ───────────── Auth (Better Auth core + organization and admin plugins) ───────────── */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  /** Platform role: "user" or "superadmin". Workspace roles live on member. */
  role: text("role").notNull().default("user"),
  banned: boolean("banned").notNull().default(false),
  banReason: text("ban_reason"),
  banExpires: ts("ban_expires"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: ts("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    activeOrganizationId: text("active_organization_id"),
    /** Set when a super admin is signed in as this user. */
    impersonatedBy: text("impersonated_by"),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: ts("access_token_expires_at"),
    refreshTokenExpiresAt: ts("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: ts("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: doublePrecision("last_request").notNull(),
});

/** A Better Auth organization is a Riavelon workspace. */
export const organization = pgTable("organization", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  logo: text("logo"),
  metadata: text("metadata"),
  createdAt: createdAt(),
});

export const member = pgTable(
  "member",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("member"),
    createdAt: createdAt(),
  },
  (t) => [index("member_org_idx").on(t.organizationId), index("member_user_idx").on(t.userId)],
);

export const invitation = pgTable(
  "invitation",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role"),
    status: text("status").notNull().default("pending"),
    expiresAt: ts("expires_at").notNull(),
    createdAt: createdAt(),
    inviterId: text("inviter_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("invitation_org_idx").on(t.organizationId), index("invitation_email_idx").on(t.email)],
);

/* ───────────── Workspace domain ───────────── */

const workspaceId = () =>
  text("workspace_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" });

export const workspaceSettings = pgTable(
  "workspace_settings",
  {
    workspaceId: workspaceId(),
    key: text("key").notNull(),
    value: jsonb("value").notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.key] })],
);

export const handbook = pgTable("handbook", {
  workspaceId: text("workspace_id")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  businessName: text("business_name").notNull().default(""),
  tagline: text("tagline").notNull().default(""),
  industry: text("industry").notNull().default(""),
  description: text("description").notNull().default(""),
  website: text("website").notNull().default(""),
  location: text("location").notNull().default(""),
  offerings: text("offerings").notNull().default(""),
  audience: text("audience").notNull().default(""),
  audiencePains: text("audience_pains").notNull().default(""),
  competitors: text("competitors").notNull().default(""),
  voice: jsonb("voice").$type<BrandVoice>().notNull(),
  colors: jsonb("colors").$type<BrandColors>().notNull(),
  fonts: jsonb("fonts").$type<BrandFonts>().notNull(),
  logoAssetId: text("logo_asset_id"),
  platforms: jsonb("platforms").$type<PlatformId[]>().notNull().default([]),
  postsPerWeek: integer("posts_per_week").notNull().default(4),
  goals: jsonb("goals").$type<string[]>().notNull().default([]),
  contentPillars: jsonb("content_pillars").$type<string[]>().notNull().default([]),
  hashtags: jsonb("hashtags").$type<string[]>().notNull().default([]),
  doRules: jsonb("do_rules").$type<string[]>().notNull().default([]),
  dontRules: jsonb("dont_rules").$type<string[]>().notNull().default([]),
  language: text("language").notNull().default("English"),
  summary: text("summary").notNull().default(""),
  onboardedAt: ts("onboarded_at"),
  updatedAt: updatedAt(),
});

export const preferences = pgTable(
  "preferences",
  {
    id: text("id").primaryKey(),
    workspaceId: workspaceId(),
    content: text("content").notNull(),
    source: text("source", { enum: ["owner", "riavelon"] }).notNull(),
    assignmentId: text("assignment_id"),
    createdAt: createdAt(),
  },
  (t) => [index("preferences_ws_idx").on(t.workspaceId)],
);

export const ASSET_KINDS = ["image", "video", "audio"] as const;
export const ASSET_ORIGINS = ["upload", "stock", "generated", "render"] as const;

export const assets = pgTable(
  "assets",
  {
    id: text("id").primaryKey(),
    workspaceId: workspaceId(),
    kind: text("kind", { enum: ASSET_KINDS }).notNull(),
    name: text("name").notNull(),
    storageKey: text("storage_key").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    width: integer("width"),
    height: integer("height"),
    duration: doublePrecision("duration"),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    origin: text("origin", { enum: ASSET_ORIGINS }).notNull(),
    attribution: text("attribution"),
    status: text("status", { enum: ["pending", "ready"] }).notNull().default("ready"),
    uploadedBy: text("uploaded_by"),
    createdAt: createdAt(),
  },
  (t) => [index("assets_ws_kind_idx").on(t.workspaceId, t.kind, t.createdAt)],
);

export const designs = pgTable(
  "designs",
  {
    id: text("id").primaryKey(),
    workspaceId: workspaceId(),
    name: text("name").notNull(),
    preset: text("preset").notNull(),
    document: jsonb("document").$type<DesignDocument>().notNull(),
    renderAssetId: text("render_asset_id"),
    renderedAt: ts("rendered_at"),
    createdBy: text("created_by", { enum: ["owner", "riavelon"] }).notNull(),
    assignmentId: text("assignment_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("designs_ws_idx").on(t.workspaceId, t.updatedAt)],
);

export const videos = pgTable(
  "videos",
  {
    id: text("id").primaryKey(),
    workspaceId: workspaceId(),
    name: text("name").notNull(),
    project: jsonb("project").$type<VideoProject>().notNull(),
    posterAssetId: text("poster_asset_id"),
    renderAssetId: text("render_asset_id"),
    renderStatus: text("render_status", { enum: ["idle", "queued", "rendering", "ready", "failed"] }).notNull().default("idle"),
    renderProgress: integer("render_progress").notNull().default(0),
    renderError: text("render_error"),
    renderedAt: ts("rendered_at"),
    createdBy: text("created_by", { enum: ["owner", "riavelon"] }).notNull(),
    assignmentId: text("assignment_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("videos_ws_idx").on(t.workspaceId, t.updatedAt)],
);

export const POST_STATUSES = ["draft", "in_review", "changes_requested", "approved", "publishing", "published", "failed"] as const;

export const posts = pgTable(
  "posts",
  {
    id: text("id").primaryKey(),
    workspaceId: workspaceId(),
    title: text("title").notNull(),
    caption: text("caption").notNull().default(""),
    variants: jsonb("variants").$type<PostVariants>().notNull().default({}),
    hashtags: jsonb("hashtags").$type<string[]>().notNull().default([]),
    platforms: jsonb("platforms").$type<PlatformId[]>().notNull().default([]),
    mediaAssetIds: jsonb("media_asset_ids").$type<string[]>().notNull().default([]),
    designId: text("design_id"),
    videoId: text("video_id"),
    status: text("status", { enum: POST_STATUSES }).notNull().default("draft"),
    scheduledAt: ts("scheduled_at"),
    publishedAt: ts("published_at"),
    results: jsonb("results").$type<PublishResult[]>().notNull().default([]),
    reviewNote: text("review_note"),
    rationale: text("rationale"),
    createdBy: text("created_by", { enum: ["owner", "riavelon"] }).notNull(),
    assignmentId: text("assignment_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("posts_ws_status_idx").on(t.workspaceId, t.status),
    index("posts_ws_scheduled_idx").on(t.workspaceId, t.scheduledAt),
    index("posts_due_idx").on(t.status, t.scheduledAt),
  ],
);

export const channels = pgTable(
  "channels",
  {
    id: text("id").primaryKey(),
    workspaceId: workspaceId(),
    platform: text("platform").notNull(),
    name: text("name").notNull(),
    handle: text("handle").notNull().default(""),
    credentials: text("credentials").notNull(),
    status: text("status", { enum: ["connected", "error"] }).notNull().default("connected"),
    lastError: text("last_error"),
    lastUsedAt: ts("last_used_at"),
    createdAt: createdAt(),
  },
  (t) => [index("channels_ws_idx").on(t.workspaceId)],
);

export const ASSIGNMENT_STATUSES = ["todo", "in_progress", "waiting", "review", "done", "cancelled"] as const;
export const ASSIGNMENT_TYPES = ["posts", "campaign", "graphic", "video", "content_plan", "repurpose", "research"] as const;

export const assignments = pgTable(
  "assignments",
  {
    id: text("id").primaryKey(),
    workspaceId: workspaceId(),
    number: integer("number").notNull(),
    title: text("title").notNull(),
    type: text("type", { enum: ASSIGNMENT_TYPES }).notNull(),
    brief: jsonb("brief").$type<AssignmentBrief>().notNull(),
    status: text("status", { enum: ASSIGNMENT_STATUSES }).notNull().default("todo"),
    priority: text("priority", { enum: ["low", "normal", "high", "urgent"] }).notNull().default("normal"),
    dueAt: ts("due_at"),
    deliverables: jsonb("deliverables").$type<Deliverable[]>().notNull().default([]),
    handInNote: text("hand_in_note"),
    revisions: integer("revisions").notNull().default(0),
    working: boolean("working").notNull().default(false),
    currentStep: text("current_step"),
    source: text("source", { enum: ["owner", "responsibility"] }).notNull().default("owner"),
    responsibilityId: text("responsibility_id"),
    createdByUserId: text("created_by_user_id"),
    startedAt: ts("started_at"),
    handedInAt: ts("handed_in_at"),
    completedAt: ts("completed_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("assignments_ws_number_uq").on(t.workspaceId, t.number),
    index("assignments_ws_status_idx").on(t.workspaceId, t.status),
  ],
);

export const ASSIGNMENT_EVENT_KINDS = [
  "created",
  "log",
  "comment",
  "question",
  "answer",
  "hand_in",
  "approved",
  "changes_requested",
  "status",
  "error",
] as const;

export const assignmentEvents = pgTable(
  "assignment_events",
  {
    id: text("id").primaryKey(),
    workspaceId: workspaceId(),
    assignmentId: text("assignment_id")
      .notNull()
      .references(() => assignments.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ASSIGNMENT_EVENT_KINDS }).notNull(),
    actor: text("actor", { enum: ["riavelon", "user", "system"] }).notNull(),
    userId: text("user_id"),
    body: text("body").notNull().default(""),
    data: jsonb("data").$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [index("assignment_events_idx").on(t.assignmentId, t.createdAt)],
);

export const agentRuns = pgTable(
  "agent_runs",
  {
    id: text("id").primaryKey(),
    workspaceId: workspaceId(),
    assignmentId: text("assignment_id").references(() => assignments.id, { onDelete: "cascade" }),
    purpose: text("purpose").notNull(),
    status: text("status", { enum: ["running", "completed", "waiting", "failed", "blocked"] }).notNull().default("running"),
    messages: jsonb("messages").$type<unknown[]>().notNull().default([]),
    iterations: integer("iterations").notNull().default(0),
    costUsd: doublePrecision("cost_usd").notNull().default(0),
    error: text("error"),
    startedAt: createdAt(),
    finishedAt: ts("finished_at"),
  },
  (t) => [index("agent_runs_assignment_idx").on(t.assignmentId, t.startedAt)],
);

export const responsibilities = pgTable(
  "responsibilities",
  {
    id: text("id").primaryKey(),
    workspaceId: workspaceId(),
    name: text("name").notNull(),
    type: text("type", { enum: ASSIGNMENT_TYPES }).notNull(),
    instruction: text("instruction").notNull(),
    schedule: jsonb("schedule").$type<ResponsibilitySchedule>().notNull(),
    enabled: boolean("enabled").notNull().default(true),
    nextRunAt: ts("next_run_at"),
    lastRunAt: ts("last_run_at"),
    lastAssignmentId: text("last_assignment_id"),
    runCount: integer("run_count").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("responsibilities_due_idx").on(t.enabled, t.nextRunAt)],
);

export const INBOX_KINDS = ["question", "hand_in", "report", "failure", "budget", "info"] as const;

export const inboxItems = pgTable(
  "inbox_items",
  {
    id: text("id").primaryKey(),
    workspaceId: workspaceId(),
    kind: text("kind", { enum: INBOX_KINDS }).notNull(),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    href: text("href"),
    assignmentId: text("assignment_id"),
    resolvedAt: ts("resolved_at"),
    readAt: ts("read_at"),
    createdAt: createdAt(),
  },
  (t) => [index("inbox_ws_idx").on(t.workspaceId, t.createdAt)],
);

export const activity = pgTable(
  "activity",
  {
    id: text("id").primaryKey(),
    workspaceId: workspaceId(),
    actor: text("actor", { enum: ["user", "riavelon", "system"] }).notNull(),
    userId: text("user_id"),
    verb: text("verb").notNull(),
    subjectType: text("subject_type").notNull(),
    subjectId: text("subject_id"),
    summary: text("summary").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("activity_ws_idx").on(t.workspaceId, t.createdAt)],
);

export const aiUsage = pgTable(
  "ai_usage",
  {
    id: text("id").primaryKey(),
    workspaceId: workspaceId(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    purpose: text("purpose").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    cacheReadTokens: integer("cache_read_tokens").notNull().default(0),
    cacheWriteTokens: integer("cache_write_tokens").notNull().default(0),
    units: integer("units").notNull().default(0),
    costUsd: doublePrecision("cost_usd").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("ai_usage_ws_idx").on(t.workspaceId, t.createdAt)],
);


export type User = typeof user.$inferSelect;
export type Organization = typeof organization.$inferSelect;
export type Member = typeof member.$inferSelect;
export type Handbook = typeof handbook.$inferSelect;
export type Preference = typeof preferences.$inferSelect;
export type Asset = typeof assets.$inferSelect;
export type AssetKind = Asset["kind"];
export type Design = typeof designs.$inferSelect;
export type Video = typeof videos.$inferSelect;
export type Post = typeof posts.$inferSelect;
export type PostStatus = Post["status"];
export type Channel = typeof channels.$inferSelect;
export type Assignment = typeof assignments.$inferSelect;
export type AssignmentStatus = Assignment["status"];
export type AssignmentType = Assignment["type"];
export type AssignmentEvent = typeof assignmentEvents.$inferSelect;
export type AgentRun = typeof agentRuns.$inferSelect;
export type Responsibility = typeof responsibilities.$inferSelect;
export type InboxItem = typeof inboxItems.$inferSelect;
export type Activity = typeof activity.$inferSelect;
