# 05 · Stack Decisions — layer by layer

Each layer: what the product needs → options weighed → decision → why. Re-read before adding any dependency.

## Product framing that drives every choice
Riavelon **replaces a junior employee**: social media manager + junior designer + basic video editor.
The owner **manages** Riavelon (assignments, responsibilities, reviews, feedback, reports). Riavelon **works in the
background** and hands in finished output. There is **no chat UI**. AI models are Riavelon's tools, invisible
to the owner. Consequences: background job execution is the core runtime, outputs are structured artifacts
(posts, designs, videos, plans), communication is task-scoped (comments, questions, hand-ins, reports).

---

## 1. Frontend framework
| Need | Rich interactive editors (canvas, timeline), dashboards, SEO-irrelevant authenticated app, fast iteration |
|---|---|
| Options | Next.js · Remix/React Router 7 · Vite SPA + separate API · SvelteKit · Nuxt |
| **Decision** | **Next.js 16 (App Router, React 19)** |
| Why | Owner works in JS; largest ecosystem for the libraries we need (Fabric, dnd-kit, radix); server components keep tenant data fetching on the server; server actions give typed mutations without hand-written REST for the UI; first-class Docker standalone output. |

## 2. UI system
| Decision | Tailwind v4 + radix-ui primitives + own component kit, `motion` for animation, lucide icons, sonner toasts, cmdk palette |
|---|---|
| Why | Radix gives accessibility (focus traps, keyboard nav) without imposing a look; own kit keeps the "Aurora Glass" identity consistent. Rejected MUI/Chakra (heavy, generic look). |

## 3. Backend / API
| Options | Next.js route handlers + server actions (BFF) · Django/DRF · FastAPI · NestJS · Hono service |
|---|---|
| **Decision** | **Next.js BFF for UI requests + separate Node worker service for all work** |
| Why | The heavy lifting is background work, not request/response APIs. A separate API service would only proxy the DB for one client. Python rejected: renderers must be the same JS as the editors (see 9), schemas would be duplicated across languages, numpy/pandas have no job here. If a public API or mobile app is needed later, add a Hono service over `@riavelon/core` — the domain logic already lives there. |

## 4. Database
| Needs | Multi-tenant isolation, relations (workspace→assignment→deliverables→posts→channels→results), transactions across data + job enqueue, aggregates for performance reports, flexible documents (design/video JSON, AI transcripts) |
|---|---|
| Options | **PostgreSQL** · MongoDB · MySQL · SQLite/libSQL |
| **Decision** | **PostgreSQL 17** |
| Why | Data is relational first; JSONB covers the document-shaped parts with indexing. Same database hosts the job queue transactionally (enqueue a publish job in the same transaction that approves a post — impossible to get out of sync). Reports are SQL aggregates. Mongo rejected: no cross-collection transactions with the queue, weaker referential integrity for tenant scoping, reports would need pipelines that duplicate SQL. SQLite rejected: single-writer, no multi-instance deployment. |

## 5. ORM / migrations
| Decision | **Drizzle ORM** + `postgres` (postgres.js) driver, drizzle-kit SQL migrations committed to git |
|---|---|
| Why | Typed SQL with no runtime engine/binary (Prisma's engine complicates Docker images); schema in TS shared by web + worker; plain SQL migrations reviewable in PRs. |

## 6. Background jobs & scheduling
| Options | pg-boss · BullMQ (+Redis) · Temporal · Inngest/Trigger.dev (SaaS) · cron in web process |
|---|---|
| **Decision** | **pg-boss** in a dedicated worker service |
| Why | Durable retries with backoff, database claims for exactly-once work, cron schedules, dead-letter, horizontal scaling — on the Postgres we already run. BullMQ needs Redis (another stateful service). Temporal is excellent but heavy for this scale. SaaS schedulers add vendor lock and a public callback surface. |

## 7. File storage
| Decision | **S3-compatible object storage** via AWS SDK v3 (AWS S3, Cloudflare R2, Backblaze B2, Wasabi in prod; SeaweedFS in local dev) + a local-disk driver for single-node installs |
|---|---|
| Why | Media is large and must be reachable by the worker, renderer and social APIs (Instagram needs a public URL → presigned GET). MinIO is no longer distributed as images, hence SeaweedFS for dev. |

## 8. Authentication & tenancy
| Options | Better Auth · Auth.js · Clerk/Auth0 (SaaS) · hand-rolled |
|---|---|
| **Decision** | **Better Auth** with the organization plugin (workspaces, roles, invitations) |
| Why | Self-hosted, Drizzle adapter, sessions in Postgres, password reset + email verification flows, rate limiting, organizations with owner/admin/member roles out of the box. Hand-rolled auth rejected for production. Clerk rejected: user data leaves the deployment, per-MAU cost. |

## 9. Media rendering
| Need | Server-side output identical to the in-browser editors, so Responsibilities can produce and publish media with no browser open |
|---|---|
| **Decision** | Worker drives **Playwright Chromium** against signed `/render/*` routes that run the *same* Fabric/canvas code as the editors; frames → **ffmpeg** (`ffmpeg-static`) → MP4 H.264/AAC |
| Why | One renderer, zero drift. Remotion rejected (commercial license required for companies > 3 people — Riavelon must be usable by others). Python/MoviePy rejected (second renderer). |

## 10. AI — Riavelon's tools
| Tool | Decision | Why |
|---|---|---|
| Reasoning, writing, planning, design layout, storyboarding | **Claude (`claude-opus-5-5`)** via `@anthropic-ai/sdk`, streaming manual tool loop in the worker, adaptive thinking, server-side refusal fallback | Strongest at following a brand handbook and producing structured output via tools. Manual loop (not Managed Agents) because tools act on tenant data and need trust-level gates + per-workspace cost accounting. |
| Web research (trends, holidays, competitors) | Claude server tool `web_search` | No extra vendor. |
| Stock photography & b-roll | **Pexels API** (free key) | What a real junior uses daily; gives designs and reels real imagery. |
| Image generation (optional) | Pluggable `ImageProvider`: OpenAI Images (`gpt-image-1`) | Claude does not generate pixels; a junior designer uses an image generator for hero visuals. Off unless a key is configured. |
| Credentials | Per workspace, encrypted (AES-256-GCM); optional operator-provided platform key; monthly budget cap per workspace | Multi-tenant cost control. |

## 11. Social publishing
Adapter per platform behind one interface. Direct: Bluesky, Mastodon, Telegram, Discord, LinkedIn, Facebook Pages, Instagram (Graph API + presigned media URL), X. Universal: signed webhook (Zapier/Make/n8n). Fallback: manual hand-off (download + copy caption) — honest when an API needs an app review.

## 12. Email
nodemailer SMTP (any provider: SES, Postmark, Resend SMTP); console transport in development. Used for invites, password reset, Riavelon's daily/weekly report digest.

## 13. Observability & operations
pino structured logs (JSON in prod) in web + worker · `/api/health` (DB + storage) · job history visible in-app (every run, error, retry) · graceful shutdown in worker.

## 14. Quality
TypeScript strict across packages · ESLint (next config) · Vitest for core logic (schedules, token resolution, adapters, budget math, validation) · GitHub Actions CI: install → lint → typecheck → test → build.

## 15. Deployment
Docker images: `web` (Next standalone) and `worker` (Playwright base image with Chromium + ffmpeg). `docker-compose.prod.yml` runs web, worker, postgres; S3 is external (or SeaweedFS service). Migrations run as a one-shot step before web/worker start.
