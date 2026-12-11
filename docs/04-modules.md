# 04 · Modules & Acceptance Criteria (v2 — managed employee, no chat)

## Management model
| Real-world management | In Riavelon |
|---|---|
| Hiring interview + onboarding | **Onboarding** → produces the **Handbook** |
| Job description | **Responsibilities** (recurring duties with schedules) |
| "Can you do X by Friday?" | **Assignments** with a structured brief per work type |
| Slack DM "quick question…" | **Questions** on the assignment (status *Waiting on you*), surfaced in **Inbox** |
| "Here's the draft" | **Hand-in** → **Review** queue |
| "Change this" | **Request changes** with notes → revision round, lesson saved to Handbook |
| Daily standup / EOD report | **Daily report** + **Weekly report** in Inbox (and email) |
| Probation → trust | **Trust level** (Supervised / Trusted / Autonomous) |
| Performance review | **Performance** page |
| Tools the employee uses | **Settings → Tools** (Claude, optional Gemini, Pexels, image generator) and **Channels** |

## Navigation
- **Work**: Desk · Assignments · Review · Inbox
- **Output**: Calendar · Posts · Design Studio · Video Editor · Assets
- **Management**: Responsibilities · Handbook · Performance
- **Settings** (Employee, Tools, Channels, Team, Account)

## Desk (`/`)
Morning-briefing layout: greeting + Riavelon status (on shift, working on N, waiting on you N); **Needs your attention** (hand-ins, questions, failed publishes); **In progress** (assignments with live step text, e.g. "Designing visual 2 of 3"); **This week** schedule strip; **Today's report** from Riavelon; quick "Assign work" CTA; KPI tiles.

## Assign work (dialog, global) & Assignments (`/assignments`, `/assignments/[id]`)
- Work types with tailored brief fields:
  - *Social posts*: topic/goal, number of posts, platforms, include visuals (design/stock/AI image/none), publish window.
  - *Campaign*: objective, offer, dates, channels, deliverable count.
  - *Graphic / poster*: purpose, format(s), headline/copy, must-include, references (assets).
  - *Video / reel*: goal, length, aspect, footage (my photos and clips, stock, or designed graphics), music, on-screen text. Riavelon builds the reel from the owner's reference photos (viewed first, slow zoom) and/or graphics it designs in the video's shape (shown whole, no zoom or overlay text), so no footage or video model is needed.
  - *Content plan*: period, cadence, pillars to cover.
  - *Repurpose*: source text/URL → formats wanted.
  - *Research*: question → report.
- Common: instructions (free text), reference assets, deadline, priority, approval mode.
- Board: To do · In progress · Waiting on you · In review · Done. Detail page: brief, live work log (steps Riavelon took), deliverables gallery, questions/comments thread, revision history, Approve / Request changes.

## Review (`/review`)
All hand-ins with rich previews (post mock per platform, design render, video player). Approve, Approve & schedule, Request changes (notes), Reject. Bulk approve. Keyboard: A approve, R request changes, J/K navigate.

## Inbox (`/inbox`)
Riavelon's messages: questions (answer inline → resumes the assignment), hand-in notices, daily/weekly reports, publish failures, budget warnings. Read/unread, filters.

## Responsibilities (`/responsibilities`)
Recurring duties = job description. Presets: "Keep the calendar full (N posts/week)", "Weekly content plan every Monday", "Weekly reel from new uploads", "Daily trend check", "Friday performance recap". Custom: instruction + schedule (daily/weekly/monthly + time, in workspace timezone). Each run creates an assignment (so it flows through Review). Enable/disable, run now, run history.

## Calendar (`/calendar`) & Posts (`/posts`, `/posts/[id]`)
Month/week calendar, drag to reschedule. Post editor (owner can edit Riavelon's work directly): platforms, per-platform captions with limits, hashtags, media (assets/designs/videos), schedule, live platform previews, status actions. Publish results per channel with links.

## Design Studio (`/studio`, `/studio/[id]`)
Gallery (stored renders), new from preset/template. Fabric editor: elements, text styles, brand kit panel, stock photo search, uploads, layers, inspector, alignment/snapping, undo/redo, export PNG/JPG, autosave + thumbnail render.

## Video Editor (`/videos`, `/videos/[id]`)
Gallery, new by aspect. Editor: media bin (assets + stock video search), preview player, multi-track timeline (visual/text/audio), trim/split/move, text animations, transitions, volume/fades, inspector, export (server render job → MP4 asset).

## Assets (`/assets`)
Upload (direct to storage via presigned PUT), grid/list, filters, search, preview, rename, tags, delete, usage hints.

## Handbook (`/handbook`)
Brand identity, voice, visuals (colors, fonts, logo), audience & goals, content pillars, do/don't rules, **Learned preferences** (from feedback; editable/deletable).

## Performance (`/performance`)
Range 7/30/90 days: shipped (posts published, designs, videos), approval rate first-time, avg revision rounds, on-time rate, estimated hours saved, AI + tool cost vs salary benchmark, output per day chart, work mix, recent hand-ins.

## Settings (`/settings`)
- Employee: name, hue, role title, trust level, working hours, timezone, salary benchmark; end-of-day and weekly report switches (one report per working day at most: the weekly one on Fridays).
- Tools: active AI switch (Claude or Gemini, only providers with a key), Claude key and optional Gemini key (status, test), monthly budget, Pexels key, image generator key.
- Channels: connect per platform with guided credential forms, test, disconnect.
- Team: members, roles, invite by email (Better Auth organizations).
- Account: profile, password.

## Media limits
Largest file per type from `MAX_IMAGE_UPLOAD_MB`, `MAX_VIDEO_UPLOAD_MB`, `MAX_AUDIO_UPLOAD_MB` (defaults 10 / 100 / 100). Checked when an upload is reserved (before any bytes are sent), again after it lands (oversized files are deleted), and for everything Riavelon stores itself (renders, stock imports, AI images). The upload box shows the current limits.

## Super admin (`/admin`)
Platform-wide console for the server operator (`user.role = superadmin`), outside any workspace.
- Overview: accounts, new sign-ups this week, workspaces, active sessions, suspended accounts, all-time output, AI spend this month.
- Users: search and filter (everyone, super admins, suspended); per account: workspaces and roles, sign-in methods, devices and IPs of recent sessions. Actions: sign in as, make/remove super admin, mark email verified, set password (signs them out), sign out of all devices, suspend (with reason and duration) / restore, delete (also deletes workspaces where they are the only member).
- Workspaces: search; owner, members, assignments, posts, AI spend this month. Actions: open as owner, sign in as any member, delete.
- While signed in as someone, a banner on every page shows who and returns to the console.
