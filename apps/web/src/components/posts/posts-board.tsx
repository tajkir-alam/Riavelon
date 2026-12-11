"use client";

/* eslint-disable @next/next/no-img-element */
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, Copy, MoreHorizontal, PenSquare, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { PostStatus } from "@riavelon/core/db/schema";
import { PLATFORM_IDS, PLATFORMS, type PlatformId } from "@riavelon/core/domain";
import { useShell } from "@/components/shell/shell-context";
import { Badge, Button, EmptyState, Input } from "@/components/ui";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select } from "@/components/ui/select";
import { deletePostAction, duplicatePostAction } from "@/features/posts/actions";
import type { PostDTO } from "@/features/posts/dto";
import { cn, truncate } from "@/lib/utils";
import { PlatformGlyph, PlatformStack } from "./platform";
import { POST_STATUS, PostStatusBadge } from "./status";
import { formatZoned } from "./time";

type Tab = "all" | "draft" | "in_review" | "changes_requested" | "scheduled" | "published" | "failed";

const TABS: { id: Tab; label: string; statuses: PostStatus[] }[] = [
  { id: "all", label: "All", statuses: [] },
  { id: "draft", label: "Drafts", statuses: ["draft"] },
  { id: "in_review", label: "In review", statuses: ["in_review"] },
  { id: "changes_requested", label: "Changes requested", statuses: ["changes_requested"] },
  { id: "scheduled", label: "Scheduled", statuses: ["approved", "publishing"] },
  { id: "published", label: "Published", statuses: ["published"] },
  { id: "failed", label: "Failed", statuses: ["failed"] },
];

export function PostsBoard({ posts, initialTab = "all" }: { posts: PostDTO[]; initialTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [platform, setPlatform] = useState<PlatformId | "all">("all");
  const [query, setQuery] = useState("");

  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => [t.id, t.statuses.length ? posts.filter((p) => t.statuses.includes(p.status)).length : posts.length])) as Record<Tab, number>, [posts]);

  const visible = useMemo(() => {
    const statuses = TABS.find((t) => t.id === tab)!.statuses;
    const q = query.trim().toLowerCase();
    const list = posts.filter(
      (p) =>
        (!statuses.length || statuses.includes(p.status)) &&
        (platform === "all" || p.platforms.includes(platform)) &&
        (!q || p.title.toLowerCase().includes(q) || p.caption.toLowerCase().includes(q) || p.hashtags.some((h) => h.toLowerCase().includes(q.replace(/^#/, "")))),
    );
    if (tab === "scheduled") return list.sort((a, b) => (a.scheduledAt ?? "9").localeCompare(b.scheduledAt ?? "9"));
    if (tab === "published") return list.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
    return list;
  }, [posts, tab, platform, query]);

  return (
    <>
      <div className="mb-5 flex gap-1 overflow-x-auto rounded-xl border border-border bg-white/[0.025] p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-2 rounded-lg px-3 text-[13px] font-medium transition-all",
              tab === t.id ? "bg-white/[0.08] text-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]" : "text-fg-muted hover:text-fg",
            )}
          >
            {t.label}
            <span className={cn("rounded-md px-1.5 font-mono text-[10.5px]", tab === t.id ? "bg-white/10" : "bg-white/[0.04]", t.id === "failed" && counts.failed > 0 && "bg-danger/20 text-danger")}>{counts[t.id]}</span>
          </button>
        ))}
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search titles, captions and hashtags" className="pl-9" />
        </div>
        <Select
          value={platform}
          onValueChange={(v) => setPlatform(v as PlatformId | "all")}
          className="w-52"
          options={[{ value: "all", label: "All platforms" }, ...PLATFORM_IDS.map((p) => ({ value: p, label: PLATFORMS[p].label, icon: <PlatformGlyph platform={p} size={16} /> }))]}
        />
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<PenSquare />}
          title={posts.length ? "Nothing matches these filters" : "No posts yet"}
          description={posts.length ? "Try another tab, platform or search." : "Write one yourself, or assign Riavelon a batch of posts and review them here."}
          action={<Button variant="primary" asChild><Link href="/posts/new"><Plus />New post</Link></Button>}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {visible.map((post) => <PostCard key={post.id} post={post} />)}
        </div>
      )}
    </>
  );
}

function PostCard({ post }: { post: PostDTO }) {
  const router = useRouter();
  const { employee } = useShell();
  const [pending, startTransition] = useTransition();
  const cover = post.previewMedia[0];
  const when = post.publishedAt ?? post.scheduledAt;

  const duplicate = () =>
    startTransition(async () => {
      const res = await duplicatePostAction({ id: post.id });
      if (!res.ok) return void toast.error(res.error);
      toast.success("Duplicated as a draft");
      router.push(`/posts/${res.data.id}`);
    });

  const remove = () =>
    startTransition(async () => {
      if (!window.confirm(`Delete “${post.title}”? This can't be undone.`)) return;
      const res = await deletePostAction({ id: post.id });
      if (!res.ok) return void toast.error(res.error);
      toast.success("Post deleted");
      router.refresh();
    });

  return (
    <div className={cn("glass group relative flex flex-col overflow-hidden rounded-[var(--radius-lg)] transition-all hover:-translate-y-0.5 hover:border-border-strong", pending && "pointer-events-none opacity-60")}>
      <Link href={`/posts/${post.id}`} className="absolute inset-0 z-0" aria-label={`Open ${post.title}`} />
      <div className="relative aspect-[16/10] overflow-hidden">
        {cover ? (
          cover.kind === "video" ? (
            <video src={`${cover.url}#t=0.5`} preload="metadata" muted playsInline className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
          ) : (
            <img src={cover.url} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
          )
        ) : (
          <div className="relative size-full bg-aurora-soft p-4">
            <div className="absolute inset-0 bg-grid opacity-40" />
            <p className="relative line-clamp-5 text-[13px] leading-relaxed text-fg/85">{post.caption || "Empty draft"}</p>
          </div>
        )}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-2.5">
          <PostStatusBadge status={post.status} scheduled={!!post.scheduledAt} className="bg-black/55 backdrop-blur" />
          {post.previewMedia.length > 1 && <span className="rounded-full bg-black/55 px-2 py-0.5 font-mono text-[10px] text-white backdrop-blur">1/{post.previewMedia.length}</span>}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start gap-2">
          <h3 className="min-w-0 flex-1 truncate text-[14.5px] font-semibold tracking-tight">{post.title}</h3>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="relative z-10 -mt-0.5 -mr-1 rounded-lg p-1 text-fg-subtle opacity-0 transition-opacity group-hover:opacity-100 hover:bg-surface-hover hover:text-fg data-[state=open]:opacity-100" aria-label="Post actions">
                <MoreHorizontal className="size-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={() => router.push(`/posts/${post.id}`)}><PenSquare />Open</DropdownMenuItem>
              <DropdownMenuItem onSelect={duplicate}><Copy />Duplicate</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onSelect={remove} disabled={post.status === "publishing"}><Trash2 />Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {post.previewMedia.length > 0 && <p className="line-clamp-2 text-[12.5px] leading-relaxed text-fg-muted">{truncate(post.caption, 160) || "No caption"}</p>}
        {post.status === "changes_requested" && post.reviewNote && <p className="line-clamp-2 rounded-lg bg-warning/[0.08] px-2 py-1.5 text-[12px] text-warning">“{post.reviewNote}”</p>}
        {post.status === "failed" && <p className="line-clamp-2 rounded-lg bg-danger/[0.08] px-2 py-1.5 text-[12px] text-danger">{post.results.find((r) => !r.ok)?.error ?? "Publishing failed."}</p>}
        <div className="mt-auto flex items-center gap-2 pt-1.5">
          <PlatformStack platforms={post.platforms} size={20} />
          {post.createdBy === "riavelon" && <Badge tone="primary" className="ml-0.5"><Sparkles />{employee.name}</Badge>}
          <span className={cn("ml-auto flex items-center gap-1 font-mono text-[10.5px]", when ? "text-fg-muted" : "text-fg-subtle")} style={{ color: when ? POST_STATUS[post.status].color : undefined }}>
            {when && <CalendarClock className="size-3" />}
            {when ? formatZoned(when, employee.timezone, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "Unscheduled"}
          </span>
        </div>
      </div>
    </div>
  );
}
