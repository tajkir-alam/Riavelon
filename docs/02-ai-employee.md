# 02 · Riavelon's brain (v2 — background worker, no chat)

The owner never talks to a model. Riavelon's brain runs inside the **worker** when there is work:
an assignment, a revision, an answered question, a responsibility firing, or a report due.

## Run types (pg-boss jobs)
| Job | Trigger | Output |
|---|---|---|
| `assignment.run` | assignment created / answer received / changes requested | deliverables + hand-in note, or a question |
| `responsibility.tick` (cron, every minute) | due responsibilities | claims the slot (moves `nextRunAt` forward atomically), then creates an assignment and enqueues `assignment.run` |
| `post.publish-due` (cron, every minute) | approved posts with `scheduledAt <= now` | enqueues `post.publish`; the job claims the post (`approved`/`failed` → `publishing`, or a `publishing` lease older than 15 min), so duplicates skip |
| `post.publish` | above | publish results per channel |
| `design.render` / `video.render` | save in editor, Riavelon created/updated media, before publishing | PNG / MP4 asset |
| `report.daily` / `report.weekly` (cron) | after the shift on weekdays, weekly on Fridays; each switchable in Settings → Employee | inbox report (+ email); at most one per workspace-local day, the job skips if one already reached the inbox |

## Agent loop (worker)
- `claude-opus-5-5`, adaptive thinking, `output_config.effort: "high"`, streaming + `finalMessage()`, `max_tokens` 32000.
- `betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`.
- Tools set `eager_input_streaming: true`; inputs zod-validated before execution; invalid → `is_error` result.
- Stop handling: `refusal` → assignment marked blocked with note; `max_tokens` + tool_use → retry once; `pause_turn` → continue. Hard cap 30 iterations.
- Transcript persisted append-only per assignment (`agent_runs.messages`) for audit and revision rounds (thinking blocks kept).
- Each step's short `status` text is written to the assignment work log so the owner sees progress ("Searching stock photos for 'coffee shop morning'").

## System prompt layout (cache-friendly)
1. Static: role, work standards, how to use tools, hand-in rules (`cache_control`).
2. Workspace: handbook (brand, voice, visuals, rules), learned preferences, trust level, channels connected, tool availability.
3. User message: the assignment brief (+ prior revision notes / answers), current date/time in workspace timezone.

## Tools
| Tool | Effect |
|---|---|
| `log_progress` | append a work-log step (shown live) |
| `ask_owner` | post a question; assignment → *Waiting on you*; run ends |
| `search_stock_photos` / `search_stock_videos` | Pexels search → returns candidates |
| `import_stock_media` | download chosen stock item into Assets |
| `generate_image` | image provider (if configured) → Asset |
| `list_assets` | find owner uploads by kind/tag/recency |
| `create_design` / `update_design` | from template slots or freeform `DesignDocument`; enqueues render |
| `create_video` / `update_video` | storyboard `VideoProject`; enqueues render |
| `create_post` / `update_post` | captions per platform, hashtags, media/design/video refs, suggested time |
| `list_posts` | calendar awareness (avoid duplicates, fill gaps) |
| `remember` | save a durable preference learned from feedback |
| `hand_in` | finish: summary note + deliverable refs; assignment → *In review* (or auto-approve when Autonomous) |
| `web_search` (server tool) | research |

## Trust levels
| Level | Hand-ins | Publishing | New responsibilities from Riavelon |
|---|---|---|---|
| Supervised | always reviewed | only approved posts | not allowed |
| Trusted | reviewed | approved posts auto-scheduled at Riavelon's suggested time | suggested (owner enables) |
| Autonomous | posts auto-approved; owner can still revert | yes | suggested |

## Learning
Request-changes notes go into the next run's brief; Riavelon is instructed to call `remember` when the note generalises ("never use exclamation marks"). Learned preferences live in the Handbook and are editable.

## Budget
Before each model call: sum this month's `ai_usage.cost_usd` for the workspace; if ≥ budget → stop, mark assignment blocked, send inbox warning.
