# Deployment (free, no payment card)

Riavelon has two programs plus two stateful services:

| Part | What it does | Where it runs (free, no card) |
|---|---|---|
| **web** (`apps/web`, Next.js) | The app people use, API routes, render pages for the worker | **Vercel** (Hobby) |
| **worker** (`apps/worker`) | Runs the AI employee, renders designs and videos (Chromium + ffmpeg), publishes posts, sends reports. Always on. | **Your own computer**, in Docker |
| **PostgreSQL** | All data, and the job queue (pg-boss) | **Supabase** (Free) |
| **Object storage** | Uploads, renders, videos | **Backblaze B2** (10 GB free, S3-compatible) |
| **Email** | Password reset, invites, reports | **Gmail SMTP** with an app password |

Why this shape:

- **Vercel cannot run the worker.** Its functions stop after at most 5 minutes and cannot keep Chromium and ffmpeg busy in the background.
- **Hosts that keep a container running all the time and need no card do not exist.** Free VMs (Oracle, Google Cloud) and worker plans (Render, Fly.io) ask for a card; free container platforms without one put idle containers to sleep. The worker only makes outbound connections (database, storage, the web app's URL), so your own computer works with no open ports or domain. While it is off or asleep, scheduled posts, reports and assignments wait and run when it is back.
- **Supabase over Neon**: the worker checks the queue every couple of seconds, which keeps the database awake. Neon's free plan counts compute hours and would run out; Supabase's free database is always on (it pauses only after a week with no activity). Limit: 500 MB of data.
- **Backblaze B2 for storage**: no card at sign-up, and browsers upload straight to it with presigned URLs. Vercel rejects request bodies over 4.5 MB, so the Cloudinary driver (which uploads through the web app) would fail for videos there. Without a card, B2 blocks requests over the free limits instead of charging.
- **Vercel Hobby** is for personal, non-commercial use. Move to Pro before selling the product.

Region: Supabase Singapore (`ap-southeast-1`) and Vercel function region `sin1` sit next to each other. B2 has no Asian region; pick any, uploads just travel a little further.

## 1. Secret

Generate one `AUTH_SECRET`. It signs sessions and encrypts stored API keys and channel credentials, so it must be the same on web and worker and must never change after launch.

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

## 2. Database: Supabase

1. Create a project at supabase.com (region Singapore). Save the database password.
2. Open **Connect** and copy the **Transaction pooler** connection string (host `…pooler.supabase.com`, port `6543`). Put your password in it.
3. That one URL is used by both web and worker, together with:
   - `DATABASE_PREPARE=false` (transaction poolers do not support prepared statements)
   - `DATABASE_SSL=require` (encrypted connection)
   - `DATABASE_POOL_SIZE=3` on Vercel, `5` on the worker

The worker creates and updates the tables when it starts.

## 3. Storage: Backblaze B2

1. Sign up at backblaze.com (B2 Cloud Storage).
2. **Buckets → Create a Bucket**: a unique name (e.g. `riavelon-media-<something>`), **Private**.
3. **Application Keys → Add a New Application Key**: allow access to that bucket only, *Read and Write*. Copy the **keyID** and **applicationKey** (shown once).
4. The bucket page shows the **Endpoint**, e.g. `s3.us-west-004.backblazeb2.com`; the region is the middle part (`us-west-004`).

```
STORAGE_DRIVER=s3
S3_ENDPOINT=https://s3.<region>.backblazeb2.com
S3_REGION=<region>
S3_BUCKET=<bucket name>
S3_ACCESS_KEY_ID=<keyID>
S3_SECRET_ACCESS_KEY=<applicationKey>
S3_FORCE_PATH_STYLE=true
```

5. Allow browser uploads from the web app (CORS). Once `APP_URL` is known (step 5), run on your computer with the storage settings and `APP_URL` in `.env.worker`:

```bash
cd packages/core
npx tsx --env-file=../../.env.worker src/storage-cors-cli.ts
npx tsx --env-file=../../.env.worker src/storage-check-cli.ts
```

The first sets the rule (B2's web console does not show rules set this way; that is expected). The second uploads, reads and deletes a test file.

## 4. Email: Gmail SMTP

Turn on 2-step verification for the Google account, then create an **App password** (Google Account → Security → App passwords). Gmail allows about 500 emails a day.

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=you@gmail.com
SMTP_PASSWORD=<16-character app password>
EMAIL_FROM="Riavelon <you@gmail.com>"
```

## 5. Web: Vercel

1. Push the repository to GitHub.
2. In Vercel: **Add New → Project**, import the repository.
   - **Project name** decides the URL: `https://<project-name>.vercel.app`. Use it as `APP_URL`.
   - **Root Directory**: `apps/web`. Framework, install and build commands: leave the defaults (Vercel detects pnpm from the workspace).
3. **Settings → General → Node.js Version**: 22.x or newer.
4. **Settings → Functions → Function Region**: `sin1`.
5. **Settings → Environment Variables** (Production):

```
APP_URL=https://<project-name>.vercel.app
AUTH_SECRET=<from step 1>
RIAVELON_SUPER_ADMINS=you@example.com

DATABASE_URL=<Supabase transaction pooler URL>
DATABASE_PREPARE=false
DATABASE_SSL=require
DATABASE_POOL_SIZE=3

STORAGE_DRIVER=s3
S3_ENDPOINT=...  S3_REGION=...  S3_BUCKET=...
S3_ACCESS_KEY_ID=...  S3_SECRET_ACCESS_KEY=...  S3_FORCE_PATH_STYLE=true
MAX_IMAGE_UPLOAD_MB=20
MAX_VIDEO_UPLOAD_MB=200
MAX_AUDIO_UPLOAD_MB=100

SMTP_HOST=... SMTP_PORT=587 SMTP_USER=... SMTP_PASSWORD=... EMAIL_FROM=...

RIAVELON_PLATFORM_AI=off
GEMINI_MODEL=gemini-3.5-flash-lite
LOG_LEVEL=info
```

6. Deploy. Every push to the main branch deploys again. Until the worker has started once (step 6), pages fail because the tables do not exist yet.

`RIAVELON_PLATFORM_AI=off` means each workspace adds its own Claude or Gemini key in Settings → Tools.

## 6. Worker: your computer (Docker Desktop)

1. Docker Desktop must be running. In its settings turn on **Start Docker Desktop when you sign in**.
2. In the repository folder create `.env.worker` (ignored by git) with the same values as Vercel, plus the worker's own:

```
APP_URL=https://<project-name>.vercel.app
RENDER_BASE_URL=https://<project-name>.vercel.app
AUTH_SECRET=<same as Vercel>
DATABASE_URL=<same Supabase URL>
DATABASE_PREPARE=false
DATABASE_SSL=require
DATABASE_POOL_SIZE=5
WORKER_CONCURRENCY=2
# STORAGE_*, S3_*, MAX_*_UPLOAD_MB, SMTP_*, EMAIL_FROM, RIAVELON_PLATFORM_AI, GEMINI_MODEL, LOG_LEVEL: same as Vercel
```

3. Start it (the first build takes several minutes):

```bash
docker compose -f docker-compose.worker.yml up -d --build
docker compose -f docker-compose.worker.yml logs -f      # expect "Riavelon worker started"
```

4. After pulling new code: run the same `up -d --build` command again.

The container restarts by itself after crashes and when Docker Desktop starts. To keep work flowing, stop Windows from sleeping while plugged in (Settings → System → Power → Screen and sleep). Your local development setup (`pnpm dev` with `.env`) is separate and can run at the same time.

Later, with a card, the same compose file runs unchanged on any always-on Linux VM (for example Oracle Cloud Always Free): install Docker, clone the repository, copy `.env.worker`, run step 3.

## 7. First start

1. Open `https://<project-name>.vercel.app`, sign up with the email in `RIAVELON_SUPER_ADMINS`, and complete onboarding.
2. **Settings → Tools**: add a Claude or Gemini key.
3. Assign a small graphic to check the whole path: AI → design render (the worker opens the Vercel render page) → image in storage → shown in the app.
4. Upload a photo in **Assets** to check direct uploads (a CORS error in the browser console means step 3.5 used a different `APP_URL`).

## Day to day

- **Logs**: Vercel → project → Logs for web; `docker compose -f docker-compose.worker.yml logs -f` for the worker.
- **Backups**: Supabase's free plan has no automatic backups. Export now and then with `pg_dump "<Supabase session pooler URL, port 5432>" > backup.sql`.
- **Custom domain**: add it in Vercel → Domains, then update `APP_URL` and `RENDER_BASE_URL` on both sides and rerun the CORS command. `AUTH_SECRET` stays the same.

The self-hosted alternative (everything on one server with `docker-compose.prod.yml`) is described in the README.
