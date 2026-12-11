# Deployment (free hosted setup)

Riavelon has two programs plus two stateful services:

| Part | What it does | Where it runs (free) |
|---|---|---|
| **web** (`apps/web`, Next.js) | The app people use, API routes, render pages for the worker | **Vercel** (Hobby) |
| **worker** (`apps/worker`) | Runs the AI employee, renders designs and videos (Chromium + ffmpeg), publishes posts, sends reports. Always on. | A **Docker host**: Oracle Cloud Always Free VM, or your own computer |
| **PostgreSQL** | All data, and the job queue (pg-boss) | **Supabase** (Free) |
| **Object storage** | Uploads, renders, videos | **Cloudflare R2** (Free, S3-compatible) |
| **Email** | Password reset, invites, reports | **Gmail SMTP** with an app password |

Vercel cannot run the worker: its functions stop after a few minutes and cannot keep Chromium and ffmpeg busy in the background. The worker only makes outbound connections (database, storage, the web app's URL), so it needs no open ports or domain.

Notes on the free choices:

- **Supabase over Neon**: the worker checks the queue every couple of seconds, which keeps the database awake around the clock. Neon's free plan counts compute hours and would run out; Supabase's free database is always on (it only pauses after a week with no activity, which cannot happen while the worker runs). Limit: 500 MB of data.
- **R2 over Cloudinary on Vercel**: Vercel rejects request bodies over 4.5 MB. With `STORAGE_DRIVER=s3` the browser uploads straight to the bucket with a presigned URL, so file size is not limited by Vercel. The Cloudinary driver uploads through the web app and would fail for videos there.
- **Vercel Hobby** is for personal, non-commercial use. Move to Pro before selling the product.
- **Oracle Always Free** includes an Arm VM (Ampere A1; 2 OCPU and 12 GB RAM after the 2026 change, check the console for your limit). It needs a card for identity verification but is not charged unless you upgrade the account. Popular regions are sometimes out of A1 capacity; retry later or pick another availability domain.
- **Cloudflare R2** needs a payment method on file; the first 10 GB of storage each month and all downloads are free.

Put everything in or near one region. From Bangladesh, Singapore is a good choice: Supabase `ap-southeast-1`, Vercel function region `sin1`, Oracle `ap-singapore-1` (or the nearest region with A1 capacity).

## 1. Secrets you will need

Generate one `AUTH_SECRET` and keep it safe. It signs sessions and encrypts stored API keys and channel credentials, so it must be the same on web and worker and must never change after launch.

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

The worker creates and updates the tables on start (migrations). To do it before the worker exists, run from your machine with the Supabase URL and the two settings above in `.env`: `pnpm db:migrate`.

## 3. Storage: Cloudflare R2

1. In the Cloudflare dashboard open **R2**, create a bucket `riavelon-media` (Standard storage).
2. **Manage API tokens → Create API token**: permission *Object Read & Write*, limited to that bucket. Copy the Access Key ID and Secret Access Key.
3. Your endpoint is `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` (shown on the R2 overview page).
4. Bucket **Settings → CORS policy**, so browsers can upload directly:

```json
[
  {
    "AllowedOrigins": ["https://<your-app>.vercel.app"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

Settings:

```
STORAGE_DRIVER=s3
S3_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
S3_REGION=auto
S3_BUCKET=riavelon-media
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_FORCE_PATH_STYLE=true
```

Check them from your machine (with those values in `.env`): `pnpm storage:check`.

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
4. **Settings → Functions → Function Region**: `sin1` (same region as the database).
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
S3_ENDPOINT=...      S3_REGION=auto      S3_BUCKET=riavelon-media
S3_ACCESS_KEY_ID=... S3_SECRET_ACCESS_KEY=...  S3_FORCE_PATH_STYLE=true
MAX_IMAGE_UPLOAD_MB=20
MAX_VIDEO_UPLOAD_MB=200
MAX_AUDIO_UPLOAD_MB=100

SMTP_HOST=... SMTP_PORT=587 SMTP_USER=... SMTP_PASSWORD=... EMAIL_FROM=...

RIAVELON_PLATFORM_AI=off
GEMINI_MODEL=gemini-3.5-flash-lite
LOG_LEVEL=info
```

6. Deploy. Every push to the main branch deploys again.

`RIAVELON_PLATFORM_AI=off` means each workspace adds its own Claude or Gemini key in Settings → Tools. Set it to `on` with `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` (on web and worker) only if you want to pay for AI for every workspace.

## 6. Worker: Oracle Cloud Always Free VM

1. Create an Oracle Cloud account (Always Free) and choose the home region carefully; it cannot be changed.
2. **Compute → Instances → Create instance**:
   - Image: Ubuntu 24.04. Shape: **VM.Standard.A1.Flex** (Ampere), all the free OCPUs and memory.
   - Save the SSH private key. No inbound ports beyond SSH are needed.
3. Connect and install Docker and git:

```bash
ssh -i <key> ubuntu@<public-ip>
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER && exit   # log in again afterwards
```

4. Get the code. For a private repository, add a read-only **deploy key** (GitHub repository → Settings → Deploy keys) from `ssh-keygen -t ed25519` on the VM, then:

```bash
git clone git@github.com:<owner>/<repo>.git riavelon && cd riavelon
```

5. Create `.env.worker` (never committed) with the same values as Vercel, plus the worker's own:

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

6. Start it (the first build takes several minutes):

```bash
docker compose -f docker-compose.worker.yml up -d --build
docker compose -f docker-compose.worker.yml logs -f      # expect "Riavelon worker started"
```

7. Update after new commits:

```bash
git pull && docker compose -f docker-compose.worker.yml up -d --build
```

The worker restarts by itself after crashes and reboots (`restart: unless-stopped`).

**Running the worker on your own computer instead:** install Docker Desktop, put `.env.worker` in the repository folder and run the same `docker compose` command. It behaves the same, but scheduled posts, reports and assignments only run while the computer is on.

## 7. First start

1. Open `https://<project-name>.vercel.app`, sign up with the email in `RIAVELON_SUPER_ADMINS`, and complete onboarding.
2. **Settings → Tools**: add a Claude or Gemini key.
3. Assign a small graphic to check the whole path: AI → design render (worker opens the Vercel render page) → image in storage → shown in the app.
4. Upload a photo in **Assets** to check direct uploads to R2 (a CORS error in the browser console means the R2 CORS origin does not match `APP_URL`).

## Day to day

- **Logs**: Vercel → project → Logs for web; `docker compose -f docker-compose.worker.yml logs -f` for the worker.
- **Backups**: Supabase's free plan has no automatic backups. Export now and then with `pg_dump "<Supabase session pooler URL, port 5432>" > backup.sql`.
- **Custom domain**: add it in Vercel → Domains, then update `APP_URL` and `RENDER_BASE_URL` on both sides and the R2 CORS origin. `AUTH_SECRET` stays the same.

The self-hosted alternative (everything on one server with `docker-compose.prod.yml`) is described in the README.
