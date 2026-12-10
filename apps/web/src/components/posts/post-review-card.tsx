"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarClock, ExternalLink, Lightbulb, MessageSquareQuote, Sparkles } from "lucide-react";
import { PLATFORMS, type PlatformId } from "@riavelon/core/domain";
import { checkText, composeText } from "@riavelon/core/publishing";
import { useShell } from "@/components/shell/shell-context";
import { Badge } from "@/components/ui";
import type { PostDTO } from "@/features/posts/dto";
import { cn } from "@/lib/utils";
import { PlatformGlyph } from "./platform";
import { PostPreview } from "./post-preview";
import { PostStatusBadge } from "./status";
import { formatZoned } from "./time";

export type PostReviewCardProps = {
  post: PostDTO;
  /** Buttons rendered in the footer, e.g. Approve / Request changes on the Review page. */
  actions?: React.ReactNode;
  /** Hides rationale, results and the footer meta; for calendar panels and lists. */
  compact?: boolean;
  /** Makes the title a link to the editor. Defaults to /posts/[id]. Pass null to disable. */
  href?: string | null;
  className?: string;
};

export function PostReviewCard({ post, actions, compact, href, className }: PostReviewCardProps) {
  const { employee } = useShell();
  const [platform, setPlatform] = useState<PlatformId | null>(post.platforms[0] ?? null);
  const active = platform && post.platforms.includes(platform) ? platform : post.platforms[0] ?? null;
  const text = active ? composeText(post, active) : post.caption;
  const check = active ? checkText(text, active, post.previewMedia.length) : null;
  const link = href === undefined ? `/posts/${post.id}` : href;
  const results = post.status === "published" || post.status === "failed" ? post.results : [];

  return (
    <article className={cn("glass flex flex-col overflow-hidden rounded-[var(--radius-lg)]", className)}>
      <header className="flex flex-wrap items-start gap-3 border-b border-border px-4 py-3.5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <PostStatusBadge status={post.status} scheduled={!!post.scheduledAt} />
            {post.createdBy === "riavelon" && <Badge tone="primary"><Sparkles />By {employee.name}</Badge>}
            {post.assignment && (
              <Link href={`/assignments/${post.assignment.id}`} className="rounded-full border border-border px-2 py-0.5 font-mono text-[10.5px] text-fg-muted transition-colors hover:border-border-strong hover:text-fg">
                #{post.assignment.number} · {post.assignment.title}
              </Link>
            )}
          </div>
          {link ? (
            <Link href={link} className="mt-1.5 block truncate text-[15px] font-semibold tracking-tight hover:underline">{post.title}</Link>
          ) : (
            <h3 className="mt-1.5 truncate text-[15px] font-semibold tracking-tight">{post.title}</h3>
          )}
        </div>
        {(post.scheduledAt || post.publishedAt) && (
          <span className="flex items-center gap-1.5 rounded-lg bg-white/[0.04] px-2 py-1 font-mono text-[11px] text-fg-muted">
            <CalendarClock className="size-3.5" />
            {formatZoned(post.publishedAt ?? post.scheduledAt!, employee.timezone, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
          </span>
        )}
      </header>

      {post.platforms.length > 1 && (
        <div className="flex items-center gap-1 overflow-x-auto px-4 pt-3">
          {post.platforms.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPlatform(p)}
              className={cn("flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs transition-all", p === active ? "bg-white/[0.08] text-fg" : "text-fg-muted hover:text-fg")}
            >
              <PlatformGlyph platform={p} size={16} />
              {PLATFORMS[p].label}
            </button>
          ))}
        </div>
      )}

      <div className="p-4">
        {active ? (
          <PostPreview platform={active} text={text} media={post.previewMedia} when={post.publishedAt ?? post.scheduledAt} className={compact ? "max-h-[420px] overflow-hidden" : undefined} />
        ) : (
          <p className="rounded-xl border border-dashed border-border-strong p-6 text-center text-[13px] text-fg-muted">No platforms selected yet.</p>
        )}
        {check && !check.ok && text.trim() && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-warning"><AlertTriangle className="size-3.5" />{PLATFORMS[active!].label}: {check.length}/{check.limit} characters</p>
        )}
      </div>

      {!compact && (post.rationale || post.reviewNote || results.length > 0) && (
        <div className="space-y-2.5 px-4 pb-4">
          {post.rationale && (
            <div className="rounded-xl border border-primary/20 bg-primary/[0.06] p-3">
              <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-[#b9b0ff] uppercase"><Lightbulb className="size-3.5" />Why {employee.name} made it this way</p>
              <p className="text-[13px] leading-relaxed text-fg-muted">{post.rationale}</p>
            </div>
          )}
          {post.reviewNote && (
            <div className="rounded-xl border border-warning/25 bg-warning/[0.06] p-3">
              <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-warning uppercase"><MessageSquareQuote className="size-3.5" />Your feedback</p>
              <p className="text-[13px] leading-relaxed text-fg-muted">{post.reviewNote}</p>
            </div>
          )}
          {results.length > 0 && <PublishResults post={post} />}
        </div>
      )}

      {actions && <footer className="mt-auto flex flex-wrap items-center gap-2 border-t border-border px-4 py-3">{actions}</footer>}
    </article>
  );
}

export function PublishResults({ post }: { post: Pick<PostDTO, "results"> }) {
  return (
    <ul className="space-y-1.5">
      {post.results.map((r) => {
        const platform = r.platform in PLATFORMS ? (r.platform as PlatformId) : null;
        return (
          <li key={`${r.channelId}-${r.at}`} className={cn("flex items-start gap-2.5 rounded-xl border px-3 py-2 text-[12.5px]", r.ok ? "border-success/20 bg-success/[0.05]" : "border-danger/25 bg-danger/[0.06]")}>
            {platform ? <PlatformGlyph platform={platform} size={18} /> : <span className="size-[18px]" />}
            <div className="min-w-0 flex-1">
              <p className={cn("font-medium", r.ok ? "text-success" : "text-danger")}>
                {platform ? PLATFORMS[platform].label : r.platform} · {r.ok ? (r.externalId === "manual" ? "handed to you" : "live") : "failed"}
              </p>
              {r.error && <p className="mt-0.5 text-fg-muted">{r.error}</p>}
            </div>
            {r.url && (
              <a href={r.url} target="_blank" rel="noreferrer" className="flex shrink-0 items-center gap-1 text-accent hover:underline">
                View <ExternalLink className="size-3" />
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
