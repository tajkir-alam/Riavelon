# Riavelon

Riavelon is an AI employee for small businesses. It does the work of a junior social media manager, graphic designer and video editor, and you manage it the way you would manage a new hire:

- **Assign work** with a structured brief (social posts, a campaign, a poster, a reel, a content plan, repurposing, research).
- **Riavelon works in the background**: it plans, writes, designs, edits video, logs every step, and asks you when it's genuinely blocked.
- **Review hand-ins**: approve, or send back with notes. Feedback can become a lasting rule Riavelon follows from then on.
- **Responsibilities** are Riavelon's job description: recurring duties ("keep the calendar full", "weekly reel") that create assignments on schedule.
- **Approved posts publish** to your connected channels at the scheduled time.
- **Reports**: an end-of-day note on weekdays and a weekly recap on Fridays, in the inbox and by email.
- **Performance**: output, first-time approval rate, turnaround, hours saved and AI cost against a junior's salary.

There is no chat. Riavelon takes instructions through briefs, answers, reviews and the handbook, and delivers posts, graphics, videos and documents.

## What you need

| Tool | Version | Why |
| --- | --- | --- |
| Node.js | 22 or newer | Runs the web app and the worker |
| pnpm | 10 (`corepack enable`) | Workspace package manager |
| Docker Desktop | any recent | PostgreSQL and S3-compatible storage for development |

External accounts, all optional except the first:

- **Anthropic API key** (required for Riavelon to work): [console.anthropic.com](https://console.anthropic.com). Each workspace adds its own key in Settings → Tools, or the operator provides one for everyone with `RIAVELON_PLATFORM_AI=on` and `ANTHROPIC_API_KEY`.
- **Gemini API key** (optional): [aistudio.google.com/apikey](https://aistudio.google.com/apikey). Add it next to the Claude key and switch the active AI in Settings → Tools; only one works at a time. The model comes from `GEMINI_MODEL` (default `gemini-3.5-flash-lite`, free tier). Gemini free keys have no Google Search quota, so web research is skipped for them.
- **Cloudinary account** (free tier) if you'd rather not run S3 storage: set `STORAGE_DRIVER=cloudinary` and `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`. File size limits per type come from `MAX_IMAGE_UPLOAD_MB`, `MAX_VIDEO_UPLOAD_MB` and `MAX_AUDIO_UPLOAD_MB` (defaults 10 / 100 / 100, Cloudinary's free-tier caps).
- **Pexels API key** (free) for stock photos and footage.
- **OpenAI API key** for AI-generated images.
- Credentials for the social channels you want to publish to (Settings → Channels explains each one).

## Run it locally

```bash
corepack enable
pnpm install
cp .env.example .env            # then set AUTH_SECRET (the file shows how to generate one)
pnpm infra:up                   # PostgreSQL on :5433, S3 storage on :9000
pnpm db:migrate
pnpm setup:browsers             # Chromium for rendering designs and videos
pnpm dev                        # web on http://localhost:3000 + the worker
```

Sign up, create a workspace, go through the onboarding interview, add your Claude key in Settings → Tools, and assign the first piece of work.

### Super admin

The super admin console at `/admin` is for whoever runs this server. It lists every account (email, sign-up date, last sign-in and device) and every workspace, and lets you sign in as any user, suspend or restore accounts, set passwords, sign people out, promote other super admins, and delete accounts or workspaces.

Make your account a super admin in either of two ways:

- Add your email to `RIAVELON_SUPER_ADMINS` in `.env` (comma-separated for several people) and restart. The account becomes a super admin when it signs up or next signs in. This also works on a production server.
- After signing up, run `pnpm admin:grant you@company.com` (add `--revoke` to undo).

Then open **Super admin** from your account menu, or go to `/admin`.

## How it fits together

```
apps/web      Next.js 16 app: UI, server actions, auth, API routes, render pages
apps/worker   Background worker: Riavelon's work sessions, publishing, rendering, schedules, reports
packages/core Shared domain: database schema and repositories, AI employee, queue, storage,
              publishing adapters, design templates, video storyboard and compositor
```

- **PostgreSQL** (Drizzle ORM) holds everything, including the job queue (pg-boss), so there is one stateful service to run and back up.
- **Better Auth** handles accounts; organizations are workspaces, with owner / admin / member roles and email invitations. Its admin plugin adds the platform-wide super admin role.
- **Media storage** is pluggable with `STORAGE_DRIVER`: `s3` (SeaweedFS in development; AWS S3, Cloudflare R2, Backblaze B2 or the bundled SeaweedFS in production), `cloudinary` (free tier, good for trying it out) or `local` disk for single-server installs. Every driver uses the same layout: `workspaces/<workspaceId>/uploads/<userId>/<images|videos|audio>/<yyyy-mm>/<assetId>.<ext>` for people's uploads, and `workspaces/<workspaceId>/<renders|generated|stock>/...` for Riavelon's own files.
- **Riavelon's work sessions** run in the worker as a tool-use loop on the workspace's active AI (Claude Opus 5.5 by default, or Gemini): it reads the handbook, the brief and the history, uses tools to create posts, designs, videos and documents, and finishes by handing in or asking a question. Every session's transcript and cost is stored.
- **Rendering**: the worker opens the same canvas code the editors use in headless Chromium (Playwright), captures designs as images and videos frame by frame, and encodes MP4 with ffmpeg.

Read `docs/` for the full analysis, architecture decisions, the AI employee design, the design system and the module specs.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Web app and worker with hot reload |
| `pnpm build` / `pnpm start` | Production build and start |
| `pnpm typecheck` / `pnpm lint` / `pnpm test` | Checks |
| `pnpm db:generate` | Create a migration after changing `packages/core/src/db/schema.ts` |
| `pnpm db:migrate` | Apply migrations (the worker also applies them on start) |
| `pnpm storage:check` | Upload, read and delete a test file with the configured storage driver |
| `pnpm storage:cors [origin…]` | Let browsers upload straight to the S3 bucket from `APP_URL` (or the given origins) |
| `pnpm ai:check gemini` / `claude` | One tool call with an image and a reply, using the key in `.env`; nothing is saved |
| `pnpm admin:grant <email>` | Make an existing account a super admin (`--revoke` to undo) |
| `pnpm infra:up` / `pnpm infra:down` | Development database and storage |

## Deploy

**Free hosted setup, no payment card** (web on Vercel, worker in Docker on your own computer, Supabase Postgres, Backblaze B2, Gmail SMTP): step by step in [docs/06-deployment.md](docs/06-deployment.md).

**Self-hosted on one server:** `docker-compose.prod.yml` runs the full stack (PostgreSQL, SeaweedFS, web, worker) on one server:

1. Create `.env.production` with at least `APP_URL`, `AUTH_SECRET`, `POSTGRES_PASSWORD`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and SMTP settings for real emails.
2. `docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build`
3. Put a TLS reverse proxy (Caddy, Traefik, nginx) in front of port 3000 and point your domain at it.

Notes:

- Instagram, Threads and webhook channels fetch media by URL, so stored media must be reachable from the internet: set `S3_PUBLIC_ENDPOINT` to a public S3 endpoint (or a CDN in front of the bucket).
- Back up the PostgreSQL volume and the storage bucket. `AUTH_SECRET` also encrypts stored channel credentials and API keys, so keep it safe and never change it on a running install.
- Scale the worker horizontally for more parallel work; jobs are coordinated through PostgreSQL.

## Costs

Riavelon uses your own API keys, so you pay providers directly. Settings → Tools sets a monthly AI budget; Riavelon stops and tells you when it's reached. Performance shows the spend per day and per kind of work, next to the salary benchmark you set for a junior.
