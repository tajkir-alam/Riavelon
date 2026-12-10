# 03 · Design System — "Aurora Glass"

Dark, luminous, web3-flavoured: deep space background, aurora light leaking from the edges, frosted glass surfaces, neon gradient accents, mono labels. Calm enough to work in all day.

## Tokens (defined in `src/app/globals.css` as CSS vars, mapped in `@theme`)

| Token | Value | Use |
|---|---|---|
| `--bg` | `#05060B` | App background |
| `--bg-elevated` | `#0B0D16` | Sidebar, popovers |
| `--surface` | `rgb(255 255 255 / 0.035)` | Glass cards |
| `--surface-hover` | `rgb(255 255 255 / 0.06)` | Hover |
| `--border` | `rgb(255 255 255 / 0.08)` | Hairlines |
| `--border-strong` | `rgb(255 255 255 / 0.14)` | Inputs, focused |
| `--fg` | `#F3F4FA` | Primary text |
| `--fg-muted` | `#A3A7BD` | Secondary text |
| `--fg-subtle` | `#6A6F88` | Tertiary, placeholders |
| `--primary` | `#8B7CFF` | Violet — main accent |
| `--accent` | `#22D3EE` | Cyan — secondary accent |
| `--pink` | `#F472D0` | Tertiary accent |
| `--success` `--warning` `--danger` | `#34D399` `#FBBF24` `#FB7185` | Status |
| Gradient `--grad-aurora` | `linear-gradient(135deg,#8B7CFF 0%,#F472D0 50%,#22D3EE 100%)` | Hero text, primary buttons, focus glow |

Radius: `--radius-sm 8px`, `--radius 12px`, `--radius-lg 18px`, `--radius-xl 24px`.
Type: Geist Sans (UI), Geist Mono (labels, numbers, kbd). Scale 12/13/14/16/20/28/40/56. Mono labels uppercase, tracking 0.08em, 11px.

## Signature effects (utility classes in globals.css)
- `.aurora` — fixed background layer: three blurred radial blobs (violet, cyan, pink) drifting slowly + faint grid + film grain.
- `.glass` — surface bg, 1px border, `backdrop-blur-xl`, inner top highlight.
- `.glow-border` — animated gradient border via mask (hero cards, active items).
- `.text-gradient` — aurora gradient clipped to text.
- `.shimmer` — loading skeleton sweep.
- Riavelon Orb (`components/riavelon/orb.tsx`) — conic-gradient sphere, blurred halo; states: idle (slow breathe), thinking (fast spin + pulse), working (orbiting particles), offline (desaturated).

## Components (`src/components/ui`)
Button (primary = gradient, secondary = glass, ghost, outline, danger; sizes sm/md/lg/icon), Card, Badge (status tones), Input, Textarea, Select, Switch, Slider, Tabs, Dialog, Sheet (side drawer), DropdownMenu, Popover, Tooltip, Avatar, Progress, Skeleton, EmptyState, PageHeader, Kbd, Separator, ScrollArea, StatCard, SegmentedControl, ColorSwatch.

## Layout
- Sidebar 248px (collapsible to 72px), grouped nav: Workspace (Desk, Assistant, Tasks, Review), Create (Posts, Calendar, Studio, Videos, Assets), Operate (Automations, Brand, Reports), Settings at bottom with Riavelon status card.
- Topbar: page title/breadcrumb, ⌘K command palette, "Assign work" button, notifications.
- Content max-width 1440, padding 24–32px, bento grids with 16px gaps.

## Motion
- Page enter: fade + 8px rise, 220ms ease-out, children staggered 30ms.
- Hover: surface lift (bg + border brighten), 150ms.
- Dialogs: scale 0.97→1 + fade. Drawers: slide.
- Respect `prefers-reduced-motion`.

## Voice in UI copy
Speak as a workplace, not a tool: "Assign work", "Hand-ins awaiting your review", "Riavelon is drafting…", "What Riavelon knows".
