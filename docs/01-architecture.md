# 01 · Architecture (v2 — production, multi-tenant)

> v1 (single-owner, SQLite, in-process jobs) was replaced after the owner clarified Riavelon must be
> production-ready and usable by other people. This document is the source of truth.

## Stack analysis

### Workload profile
| Workload | Share | Needs |
|---|---|---|
| CRUD + auth + multi-tenant data | High | Relational DB, row scoping, migrations |
| LLM agent loop (streaming, tools against our DB) | High | Mature SDK, streaming to browser |
| Scheduled/background work (publishing, automations, task runs) | High | Durable queue, retries, cron, horizontal workers |
| Media rendering (posters → PNG, timelines → MP4) | Medium | **Identical output to the in-browser editors**, ffmpeg |
| Social platform APIs | Medium | HTTP clients, OAuth tokens, multipart uploads |
| Analytics | Low | Aggregates over a few tables (SQL is enough) |

### Options considered
| Option | Verdict |
|---|---|
| **A. TypeScript end-to-end** — Next.js web + Node worker + shared core package | **Chosen** |
| B. Next.js frontend + Django/FastAPI + Celery + Redis | Rejected: media renderers would exist twice (JS editor, Python export) and drift; every schema (design, video, post, AI tools) duplicated across languages; numpy/pandas unused by this workload; extra Redis + Python runtime to operate |
| C. Next.js only (server actions + in-process timers) | Rejected: background work dies with web instances, double-runs when scaled, no retries |

### Why A holds up in production
- **Single rendering truth.** The design editor (Fabric) and video compositor (canvas) are browser code. The worker renders final media by loading the *same* code in headless Chromium and piping frames to ffmpeg. What users see is what gets published.
- **One schema language.** Zod schemas in `@riavelon/core` validate server actions, AI tool inputs, and worker jobs, and type the editors.
- **First-class Anthropic SDK** for streaming tool loops.
- **Operationally small.** Postgres is both the database and the job queue (pg-boss). Add S3. No Redis.

## Final stack
| Concern | Choice |
|---|---|
| Web | Next.js 16 (App Router, React 19, server actions + route handlers as BFF), Tailwind v4, radix-ui, motion |
| Auth | **Better Auth**: email/password, sessions, password reset, **organization plugin = workspaces**, invitations, roles, rate limiting, **admin plugin = super admins** |
| Database | **PostgreSQL 16+** via Drizzle ORM (`postgres` driver), SQL migrations committed |
| Queue / cron | **pg-boss** (Postgres-backed: retries, cron schedules). Queues use the `standard` policy, where a `singletonKey` alone does not dedupe, so every automatic job claims its work in the database first. |
| Worker | Node 22+ service (`apps/worker`): agent runs, publishing, automations, media rendering |
| Rendering | Playwright Chromium (render routes in web app, signed tokens) + `ffmpeg-static` |
| Storage | `StorageDriver` interface: S3-compatible (`@aws-sdk/client-s3`; SeaweedFS locally), Cloudinary (authenticated assets, signed URLs) or local disk. Keys: `workspaces/<ws>/uploads/<userId>|renders|generated|stock/<kind>/<yyyy-mm>/<assetId>.<ext>` |
| AI | `@anthropic-ai/sdk` (`claude-opus-5-5`, main) and `@google/genai` (`GEMINI_MODEL`, optional) behind one provider interface; manual tool loop, per-workspace keys + budget, optional platform keys |
| Email | SMTP via nodemailer (console transport in development) |
| Logs | pino (JSON in prod, pretty in dev) |
| Tests / CI | Vitest for core logic, GitHub Actions: lint, typecheck, test, build |
| Deploy | Docker images for web + worker, `docker-compose.prod.yml` (web, worker, postgres, minio) |

## ADRs
- **ADR-1 Messages API, own loop (not Managed Agents).** Tools act on our tenant data, need trust-level approval gates and per-workspace cost accounting; no sandbox needed.
- **ADR-2 Own `DesignDocument` / `VideoProject` schemas.** Library-agnostic, AI-writable, brand tokens resolve at render time.
- **ADR-3 Multi-tenant via workspaces.** Every domain row has `workspace_id`; every query goes through `requireWorkspace()` scoped helpers. Roles: owner, admin, member. Members create/review; owner/admin manage brand, channels, AI, members.
- **ADR-4 AI credentials.** Workspace key (AES-256-GCM encrypted) → else platform `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` if the operator enables `RIAVELON_PLATFORM_AI=on`. A workspace may hold a Claude and a Gemini key; `tools.aiProvider` picks the active one, and if it has no key the other is used. No automatic fallback on errors. Monthly budget per workspace enforced before each call.
- **ADR-5 No `cacheComponents`.** Every screen is per-request tenant data; PPR adds build-time traps with no benefit.
- **ADR-6 Postgres as queue.** pg-boss keeps infra to two services (Postgres + S3) and gives transactional job enqueueing.
- **ADR-7 Two role layers.** Workspace roles (`member.role`: owner, admin, member) govern a tenant. The platform role (`user.role`: user, superadmin) governs the server and is checked by `requireSuperAdmin()` / `adminAction()`. A super admin reaches tenant data only by signing in as a member (Better Auth impersonation, 1 hour, banner on every page, original session restored on exit), so every tenant read still goes through `requireWorkspace()`. Super admins are seeded from `RIAVELON_SUPER_ADMINS` at sign-up or with `pnpm admin:grant`.
- **ADR-8 AI providers.** `core/ai/provider.ts` defines a `Conversation` (`next`, `addToolResults`, `addUserText`, `transcript`). `anthropic.ts` and `gemini.ts` each keep their native transcript so thinking signatures and server tool blocks are echoed back untouched; the agent loop, tools and usage recording are shared. Tools return neutral text/image blocks. Web research is Anthropic's web search tool or Gemini's Google Search grounding.

## Repository layout
```
riavelon/
  apps/
    web/        Next.js app — UI, server actions, route handlers, render routes
    worker/     Job consumers — agent runs, publisher, automations, renderer
  packages/
    core/       @riavelon/core — db schema/client/migrations, domain types, zod schemas,
                design & video models, AI agent + tools, publishing adapters,
                storage, queue, crypto, activity, settings, budgets
  docker/       Dockerfiles
  docs/         paperwork — read PROGRESS.md first
  docker-compose.yml        dev infra (postgres :5433, minio :9000/:9001)
  docker-compose.prod.yml   full stack
```

### `@riavelon/core` modules
`db` (schema, client, migrate) · `domain` (platforms, brand, employee types) · `design` · `video` · `ai` (client, prompts, agent loop, tools, usage/budget) · `publishing` (adapters, publish) · `storage` · `queue` (job names + payload schemas + pg-boss client) · `crypto` · `activity` · `settings` · `workspace` (scoped repositories).

## Conventions
- Server components call scoped queries `features/<domain>/queries.ts` in web; mutations are server actions in `features/<domain>/actions.ts` → validate with zod → call core → `revalidatePath`. Return `ActionResult`.
- Every query takes `workspaceId` explicitly; web obtains it only from `requireWorkspace()`.
- Long work never runs in a request: enqueue a job (`queue.send(JOBS.runTask, …)`), UI polls/streams status.
- Chat streaming is the one exception (interactive): runs in a route handler with abort handling.
- Activity log for every meaningful change. IDs: prefixed random (`post_…`). Timestamps: `timestamptz`.
- Files kebab-case, components PascalCase. Minimal comments.

## Runtime flows
- **Chat**: `POST /api/assistant/chat` → auth + workspace → budget check → agent loop streams NDJSON → tools execute against core repos → messages persisted append-only.
- **Task**: create → enqueue `task.run` → worker runs headless agent → deliverables + hand-in → status `review` → owner approves / requests changes (→ memory + re-enqueue).
- **Publishing**: cron job every minute enqueues due posts; the job claims the post atomically, so a duplicate job never posts twice → `post.publish` renders media if needed → adapters → results.
- **Automations**: stored schedule → `nextRunAt`; cron tick enqueues due ones → headless agent run → hand-in to Review.
- **Rendering**: `design.render` / `video.render` jobs → Playwright opens `/render/...?token=` → PNG / frames → ffmpeg → S3 → asset row.
