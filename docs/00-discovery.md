# 00 · Discovery & Requirements (v2)

> Revised after owner feedback: production-ready, usable by other people, and **not a chat product**.

## 1. The ask, restated
Replace a junior hire. The role is a hybrid:

| Hat | What a human junior actually does |
|---|---|
| Social media manager | Plans a content calendar, writes captions per platform, picks hashtags, schedules, publishes, keeps cadence, follows brand voice, reacts to trends, reports what shipped |
| Junior graphic designer | Makes posters/social graphics from the brand kit, resizes for formats, sources stock photos, edits designs on request |
| Basic video editor | Cuts clips, trims/splits/reorders, adds titles, captions and music, exports reels/shorts per platform |
| Reliable teammate | Takes instructions, asks when blocked, hands in work for review, accepts feedback, remembers preferences, reports progress |

The owner **manages** Riavelon exactly like that person. AI models are Riavelon's tools, invisible to the owner.

## 2. Principles
1. **Management, not conversation.** No chat window. Assignments with briefs, recurring responsibilities, questions on the task, hand-ins, reviews, reports.
2. **Onboarding = interview + handbook.** Riavelon learns the business before working.
3. **Nothing goes public without sign-off** until the owner grants trust.
4. **Feedback compounds.** Change requests become remembered preferences, visible and editable.
5. **Proactive.** Responsibilities run on schedule like a job description.
6. **Transparent.** Live work log per assignment, activity history, cost compared to a salary.

## 3. Personas
- **Owner / manager** — founder, creator or marketer. Not a designer. Wants output, checks in a few times a day.
- **Teammates** — invited members who can brief and review.
- **Operator** — whoever deploys Riavelon for others (self-host or SaaS).
- **Riavelon** — default name, renameable. Writes like a competent junior. Never invents business facts; asks instead.

## 4. Functional requirements
- **Accounts & workspaces**: sign up, sign in, password reset, create workspace, invite teammates with roles.
- **Onboarding interview** → Handbook (business, audience, voice, visuals, channels and cadence, goals, rules, trust level) → Riavelon writes back its understanding.
- **Assignments**: structured briefs per work type; statuses To do / In progress / Waiting on you / In review / Done; live work log; questions; deliverables; revisions.
- **Review**: approve, approve & schedule, request changes, reject; bulk actions.
- **Inbox**: questions, hand-ins, daily/weekly reports, failures, budget warnings.
- **Responsibilities**: recurring duties with schedules that create assignments.
- **Social**: posts with per-platform captions and previews, calendar, scheduled publishing via channel adapters, webhook and manual hand-off fallbacks.
- **Design studio**: Fabric editor, presets, brand-aware templates, stock photos, export.
- **Video editor**: multi-track timeline, text animations, transitions, audio, server-rendered MP4.
- **Assets**: uploads to object storage, stock imports, renders.
- **Performance**: output, approval rate, revisions, on-time rate, hours saved, cost vs salary.
- **Settings**: employee profile and trust, tools (AI keys, budget), channels, team, account.

## 5. Non-functional requirements
- Multi-tenant: every row scoped to a workspace; role checks on every mutation.
- Background work in a separate worker with a durable queue: survives restarts, retries, no double publishing, scales horizontally.
- PostgreSQL + S3-compatible storage; Docker images and Compose for dev and production.
- Secrets encrypted at rest; per-workspace AI budget caps.
- Strict TypeScript, lint, unit tests, CI; readable code with minimal comments.
- Memorable "Aurora Glass" dark interface.

## 6. Honest constraints
| Constraint | Decision |
|---|---|
| Claude writes and plans but doesn't make pixels | Designs use typography, brand assets, Pexels stock photos and optional AI-generated images |
| Instagram/TikTok need app review and public media URLs | Instagram via Graph API with presigned media URLs; TikTok via webhook or manual hand-off |
| Engagement analytics need per-platform read scopes | Performance covers Riavelon's output, quality and cost, not invented engagement numbers |
| Media must render with no browser open | Worker renders with headless Chromium and bundled ffmpeg |

## 7. Success criteria
- New user signs up, onboards in under 5 minutes, sees Riavelon's handbook summary.
- Assigning "3 posts for our weekend sale" yields 3 posts with captions and rendered visuals in Review, with a live work log while Riavelon works.
- Approving a scheduled post publishes it to a connected channel on time, exactly once.
- Requesting changes produces a revision and a learned preference.
- A weekly responsibility fires on schedule and its output lands in Review.
- `pnpm lint && pnpm typecheck && pnpm test && pnpm build` pass.
