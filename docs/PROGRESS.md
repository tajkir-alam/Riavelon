# PROGRESS — read this first after any context loss

**Riavelon** = an AI employee replacing a junior social media manager + junior designer + basic video editor.
**NOT a chatbot.** The owner manages Riavelon via Assignments, Responsibilities, Review, Inbox, Handbook, Performance.
Production-ready, multi-tenant (workspaces + roles), usable by other people.

Repo: `d:\experiemental-projects\riavelon`, a pnpm monorepo: `apps/web` (Next 16), `apps/worker` (Node), `packages/core` (`@riavelon/core`).
Dev infra: `docker compose up -d` → Postgres :5433 (riavelon/riavelon), SeaweedFS S3 :9000 (riavelon / riavelon-secret-key, bucket riavelon-media). Env in root `.env`.

Docs: 00-discovery · 01-architecture · 02-ai-employee · 03-design-system · 04-modules · 05-stack-decisions.

## Key decisions (don't relitigate)
- TS end-to-end; Postgres + Drizzle; pg-boss queue; Better Auth orgs = workspaces; S3 storage; Playwright + ffmpeg rendering; Claude opus-5-5 manual tool loop in worker; Pexels stock; optional OpenAI image generation.
- Next 16: no cacheComponents; `proxy.ts` replaces middleware; params/searchParams are Promises.
- MinIO images discontinued → SeaweedFS for dev S3.
- Web and worker import drizzle operators from `@riavelon/core/db/orm` (one drizzle instance; never add drizzle-orm to the apps).
- Tool API keys are encrypted at rest by `setSetting` (fields listed in SECRET_FIELDS, `enc:` prefix).
- TypeScript pinned to ~6.0.3 (typescript-eslint supports <6.1). Effects must not reset state from props: use `useOnChange` (`apps/web/src/lib/use-on-change.ts`).
- Design renders are JPEG (Instagram accepts only JPEG). Standalone Next output only when `NEXT_OUTPUT=standalone` (Docker). Worker build copies migrations to `dist/drizzle`.
- Work-type definitions (brief fields per assignment type) live in `@riavelon/core/work-types`; dialog, detail page and AI prompt all read them.
- Each assignment run is a fresh agent run with a compiled briefing (brief + history + current deliverables), not a resumed transcript.

## AI employee (packages/core/src/ai)
- `client.ts` key resolution (workspace key → platform key), budget guard, cost accounting, key verification.
- `agent.ts` streaming manual tool loop: beta messages + server-side fallback, eager input streaming + zod validation, refusal/pause_turn/max_tokens handling, nudge once, cancellation check, transcript in `agent_runs`.
- `context.ts` system prompt (handbook, voice, preferences, trust, capabilities); `briefing.ts` work order; `assignment.ts` job runner + error policy; `report.ts` daily/weekly reports (inbox + email); `onboarding.ts` handbook review + starter assignments.
- Tools: work (log_progress, ask_owner, hand_in, remember, write_document), posts (create/update/list), media (list_assets, view_image, stock search/import, generate_image), video (create/update via storyboard, `queueVideoRender`), design (create_design/update_design/view_design via templates; waits for the render and shows Riavelon the result), server web_search.

## Phases
- [x] 1 Paperwork (v2 after owner feedback)
- [x] 2 Foundation
- [x] 3 Core domain repos + AI agent + tools in worker
- [x] 4 Modules: desk, assignments, review, inbox, onboarding, handbook, settings, responsibilities, performance, assets, studio, video editor, posts/calendar/channels/publishing.
- [x] 5 Rendering pipeline: render routes + worker jobs (design JPEG, video MP4)
- [x] 6 Verify: typecheck, lint (0 problems), 262 tests, production build, end-to-end browser run on production build.
- [ ] 7 Live checks that need credentials: an assignment with a real Claude key; publishing to each real platform; Docker images built and run on Linux.

## Log
- v1 single-app SQLite prototype discarded at owner's request; UI kit, shell and design tokens kept in apps/web.
- 2026-12-10: AI core + management modules built; five parallel streams for studio, video, social, handbook/onboarding/settings, responsibilities/performance.
- 2026-12-11: streams merged; design tools added; lint unblocked and 20 hook errors fixed; e2e run (signup → onboarding → 18 pages → assignment) found and fixed the calendar Date-binding 500 and the bundled-worker migrations path.
- 2026-12-11: responsive pass (24 pages × 5 viewports, 0 overflow). Super admin console (`/admin`, Better Auth admin plugin, impersonation, suspend, migration 0001), password show/hide toggle, forgot-password link moved under the field.
- 2026-12-11: Cloudinary storage driver (STORAGE_DRIVER=cloudinary, authenticated assets, signed URLs) and a structured key layout for every driver; `pnpm storage:check`.
- 2026-12-11: per-type upload limits from env (MAX_*_UPLOAD_MB); fixed browser uploads to S3 failing with BadDigest (AWS SDK default checksums on presigned URLs).
- 2026-12-11: AI reels from the owner's photos or Riavelon's own designed graphics (verified with Gemini end to end); AI designs no longer show template sample copy (e.g. a made-up promo code) in slots left empty.
- 2026-12-11: Gemini as an optional second AI provider (provider interface, `@google/genai`, active-AI switch in Settings → Tools, `GEMINI_API_KEY` / `GEMINI_MODEL`, `pnpm ai:check`). Live run with a real Gemini key still pending.
- 2026-12-11: fixed reports being sent every minute after the shift ended (the scheduler never recorded the last report date); one report per working day, with on/off switches in Settings → Employee.
- 2026-12-11: background-run audit: report jobs skip if a report already went out that day; recurring responsibilities claim their slot before creating work; a post can only be claimed by one publish job at a time (no double posting). pg-boss `singletonKey` alone does not dedupe on standard queues.
- 2026-12-11: free hosted deployment guide (docs/06-deployment.md: Vercel + worker VM + Supabase + R2 + Gmail SMTP), worker-only compose file, DATABASE_PREPARE / DATABASE_SSL for hosted Postgres behind a transaction pooler.
- 2026-12-11: deployment guide reworked for no payment card (worker on your own computer, Backblaze B2 instead of R2); `pnpm storage:cors` sets the bucket CORS rule for browser uploads.
