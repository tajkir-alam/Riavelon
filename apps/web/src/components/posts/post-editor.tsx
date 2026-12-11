"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useOnChange } from "@/lib/use-on-change";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, CalendarCheck2, Copy, Eye, Lightbulb, MessageSquareQuote, MoreHorizontal, PlugZap, RotateCcw, Send, Sparkles, Trash2, Undo2, Wand2, Zap } from "lucide-react";
import { toast } from "sonner";
import { PLATFORM_IDS, PLATFORMS, type PlatformId } from "@riavelon/core/domain";
import { checkText, composeText } from "@riavelon/core/publishing";
import { useShell } from "@/components/shell/shell-context";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Textarea } from "@/components/ui";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { AssetDTO } from "@/features/assets/dto";
import { deletePostAction, duplicatePostAction, retryPublish, savePost } from "@/features/posts/actions";
import type { LinkedDesign, LinkedVideo, PostDraft, PostDTO, PostIntent } from "@/features/posts/dto";
import { cn } from "@/lib/utils";
import { HashtagInput } from "./hashtag-input";
import { MediaField } from "./media-field";
import { PlatformGlyph, PlatformToggle } from "./platform";
import { PostPreview } from "./post-preview";
import { PublishResults } from "./post-review-card";
import { SchedulePicker } from "./schedule-picker";
import { PostStatusBadge } from "./status";
import { formatZoned } from "./time";

type Props = { post: PostDTO | null; connected: PlatformId[]; defaultScheduledAt?: string | null };

const EMPTY: PostDraft = { title: "", caption: "", variants: {}, hashtags: [], platforms: [], mediaAssetIds: [], designId: null, videoId: null, scheduledAt: null };

export function PostEditor({ post: initial, connected, defaultScheduledAt = null }: Props) {
  const router = useRouter();
  const { employee } = useShell();
  const [post, setPost] = useState(initial);
  const [draft, setDraft] = useState<PostDraft>(() =>
    initial
      ? { id: initial.id, title: initial.title, caption: initial.caption, variants: initial.variants, hashtags: initial.hashtags, platforms: initial.platforms, mediaAssetIds: initial.mediaAssetIds, designId: initial.design?.id ?? null, videoId: initial.video?.id ?? null, scheduledAt: initial.scheduledAt }
      : { ...EMPTY, platforms: connected.slice(0, 3), scheduledAt: defaultScheduledAt },
  );
  const [media, setMedia] = useState<AssetDTO[]>(initial?.media ?? []);
  const [design, setDesign] = useState<LinkedDesign | null>(initial?.design ?? null);
  const [video, setVideo] = useState<LinkedVideo | null>(initial?.video ?? null);
  const [variantTab, setVariantTab] = useState<PlatformId | "base">("base");
  const [previewPlatform, setPreviewPlatform] = useState<PlatformId | null>(null);
  const [dirty, setDirty] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<PostIntent | "retry" | null>(null);

  const status = post?.status ?? "draft";
  const locked = status === "publishing" || status === "published";
  const previewMedia = useMemo(() => {
    const list = [...media];
    for (const extra of [design?.render, video?.render]) if (extra && !list.some((m) => m.id === extra.id)) list.push(extra);
    return list;
  }, [media, design, video]);

  const activePreview = previewPlatform && draft.platforms.includes(previewPlatform) ? previewPlatform : draft.platforms[0] ?? null;
  const checks = useMemo(() => draft.platforms.map((p) => ({ platform: p, text: composeText(draft, p), ...checkText(composeText(draft, p), p, previewMedia.length) })), [draft, previewMedia.length]);
  const overLimit = checks.filter((c) => c.length > c.limit);
  const missingChannels = draft.platforms.filter((p) => !connected.includes(p));

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const update = (patch: Partial<PostDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
  };

  const togglePlatform = (p: PlatformId) => update({ platforms: draft.platforms.includes(p) ? draft.platforms.filter((x) => x !== p) : PLATFORM_IDS.filter((x) => x === p || draft.platforms.includes(x)) });

  const submit = (intent: PostIntent) => {
    setBusy(intent);
    startTransition(async () => {
      const res = await savePost({ draft: { ...draft, mediaAssetIds: media.map((m) => m.id), designId: design?.id ?? null, videoId: video?.id ?? null }, intent });
      setBusy(null);
      if (!res.ok) return void toast.error(res.error);
      setPost(res.data);
      setDirty(false);
      setConfirmPublish(false);
      const messages: Record<PostIntent, string> = {
        save: "Saved",
        review: "Sent for review",
        approve: `Approved — goes out ${formatZoned(res.data.scheduledAt!, employee.timezone)}`,
        publish: "Publishing now…",
        unapprove: "Unscheduled and moved back to drafts",
      };
      toast.success(messages[intent]);
      if (!draft.id) router.replace(`/posts/${res.data.id}`);
      else router.refresh();
    });
  };

  const retry = () => {
    if (!post) return;
    setBusy("retry");
    startTransition(async () => {
      const res = await retryPublish({ id: post.id });
      setBusy(null);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Retrying — this page refreshes when it's done");
      setPost({ ...post, status: "publishing" });
      router.refresh();
    });
  };

  const duplicate = () =>
    startTransition(async () => {
      if (!post) return;
      const res = await duplicatePostAction({ id: post.id });
      if (!res.ok) return void toast.error(res.error);
      router.push(`/posts/${res.data.id}`);
    });

  const remove = () =>
    startTransition(async () => {
      if (!post || !window.confirm(`Delete “${post.title}”? This can't be undone.`)) return;
      const res = await deletePostAction({ id: post.id });
      if (!res.ok) return void toast.error(res.error);
      setDirty(false);
      toast.success("Post deleted");
      router.push("/posts");
    });

  useEffect(() => {
    if (status !== "publishing") return;
    const timer = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(timer);
  }, [status, router]);

  useOnChange(initial, (next) => {
    if (next && next.status !== post?.status && !dirty) setPost(next);
  });

  const canReview = status === "draft" || status === "changes_requested";
  const isApproved = status === "approved";

  return (
    <div className="pb-28">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" asChild><Link href="/posts"><ArrowLeft />Posts</Link></Button>
        <PostStatusBadge status={status} scheduled={!!post?.scheduledAt} />
        {post?.createdBy === "riavelon" && <Badge tone="primary"><Sparkles />Drafted by {employee.name}</Badge>}
        {post?.assignment && (
          <Link href={`/assignments/${post.assignment.id}`} className="rounded-full border border-border px-2.5 py-0.5 font-mono text-[11px] text-fg-muted hover:border-border-strong hover:text-fg">
            Assignment #{post.assignment.number} · {post.assignment.title}
          </Link>
        )}
        {dirty && <span className="text-xs text-fg-subtle">Unsaved changes</span>}
        {post && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" className="ml-auto" aria-label="More actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={duplicate}><Copy />Duplicate as draft</DropdownMenuItem>
              {isApproved && <DropdownMenuItem onSelect={() => submit("unapprove")}><Undo2 />Unschedule</DropdownMenuItem>}
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive disabled={status === "publishing"} onSelect={remove}><Trash2 />Delete post</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <input
        value={draft.title}
        onChange={(e) => update({ title: e.target.value })}
        disabled={locked}
        placeholder="Untitled post"
        className="mb-6 w-full bg-transparent text-2xl leading-tight sm:text-[30px] font-semibold tracking-tight outline-none placeholder:text-fg-subtle disabled:opacity-90"
        aria-label="Post title"
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,440px)]">
        <div className="space-y-5">
          {post?.status === "changes_requested" && post.reviewNote && (
            <Callout tone="warning" icon={<MessageSquareQuote />} title="Your feedback">{post.reviewNote}</Callout>
          )}
          {post?.rationale && <Callout tone="primary" icon={<Lightbulb />} title={`Why ${employee.name} made it this way`}>{post.rationale}</Callout>}
          {(status === "failed" || status === "published" || status === "publishing") && post && post.results.length > 0 && (
            <Card>
              <CardHeader><CardTitle>Publishing results</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <PublishResults post={post} />
                {status === "failed" && <Button variant="primary" size="sm" loading={busy === "retry"} onClick={retry}><RotateCcw />Retry failed channels</Button>}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Where it goes</CardTitle>
                <CardDescription>Pick the platforms. Each one gets its own preview and character limit.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                {PLATFORM_IDS.map((p) => (
                  <PlatformToggle key={p} platform={p} active={draft.platforms.includes(p)} connected={connected.includes(p)} onClick={() => !locked && togglePlatform(p)} />
                ))}
              </div>
              {missingChannels.length > 0 && !locked && (
                <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-warning">
                  <PlugZap className="size-3.5" />
                  No channel connected for {missingChannels.map((p) => PLATFORMS[p].label).join(", ")} — publishing there will fail.
                  <Link href="/settings/channels" className="text-accent hover:underline">Connect channels</Link>
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Caption</CardTitle>
                <CardDescription>Write once, then tailor it per platform where it matters.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {draft.platforms.length > 0 && (
                <div className="flex gap-1 overflow-x-auto">
                  <VariantTab active={variantTab === "base"} onClick={() => setVariantTab("base")}>Base caption</VariantTab>
                  {draft.platforms.map((p) => (
                    <VariantTab key={p} active={variantTab === p} onClick={() => setVariantTab(p)}>
                      <PlatformGlyph platform={p} size={16} />
                      {PLATFORMS[p].label}
                      {draft.variants[p]?.caption?.trim() && <span className="size-1.5 rounded-full bg-accent" title="Custom version" />}
                    </VariantTab>
                  ))}
                </div>
              )}

              {variantTab === "base" || !draft.platforms.includes(variantTab) ? (
                <Textarea value={draft.caption} disabled={locked} onChange={(e) => update({ caption: e.target.value })} placeholder="What should this post say?" className="min-h-44 text-[14.5px]" />
              ) : (
                <VariantEditor
                  platform={variantTab}
                  value={draft.variants[variantTab]?.caption}
                  base={draft.caption}
                  disabled={locked}
                  onChange={(caption) => {
                    const { [variantTab]: _previous, ...rest } = draft.variants;
                    update({ variants: caption === undefined ? rest : { ...rest, [variantTab]: { caption } } });
                  }}
                />
              )}

              {checks.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {checks.map((c) => {
                    const ratio = c.length / c.limit;
                    return (
                      <button
                        key={c.platform}
                        type="button"
                        onClick={() => setVariantTab(c.platform)}
                        className={cn(
                          "flex items-center gap-1.5 rounded-lg border px-2 py-1 font-mono text-[11px] transition-colors",
                          ratio > 1 ? "border-danger/40 bg-danger/10 text-danger" : ratio > 0.9 ? "border-warning/40 bg-warning/10 text-warning" : "border-border text-fg-muted hover:border-border-strong",
                        )}
                      >
                        <PlatformGlyph platform={c.platform} size={14} />
                        {c.length.toLocaleString()}/{c.limit.toLocaleString()}
                        {c.hashtagLimit > 0 && c.hashtags > c.hashtagLimit && <span className="text-warning">· {c.hashtags}#</span>}
                      </button>
                    );
                  })}
                </div>
              )}

              <Field label="Hashtags" hint="Added after the caption on each platform, up to that platform's sensible limit. Tags already in the text aren't repeated.">
                <HashtagInput value={draft.hashtags} onChange={(hashtags) => update({ hashtags })} disabled={locked} />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Media</CardTitle>
                <CardDescription>Attach images or a video, or link a design or video project — its latest export goes out with the post.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <MediaField
                media={media}
                onMediaChange={(m) => { setMedia(m); setDirty(true); }}
                design={design}
                onDesignChange={(d) => { setDesign(d); setDirty(true); }}
                video={video}
                onVideoChange={(v) => { setVideo(v); setDirty(true); }}
                disabled={locked}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Schedule</CardTitle>
                <CardDescription>Times are in {employee.name}&apos;s working timezone. Approved posts go out automatically.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {post?.publishedAt ? (
                <p className="text-sm text-fg-muted">Published {formatZoned(post.publishedAt, employee.timezone, { dateStyle: "full", timeStyle: "short" })}.</p>
              ) : (
                <SchedulePicker value={draft.scheduledAt} onChange={(scheduledAt) => update({ scheduledAt })} timeZone={employee.timezone} disabled={locked} />
              )}
            </CardContent>
          </Card>
        </div>

        <aside className="lg:sticky lg:top-20 lg:self-start">
          <div className="mb-3 flex items-center justify-between">
            <span className="label-mono flex items-center gap-1.5"><Eye className="size-3.5" />Live preview</span>
            {activePreview && <span className="text-xs text-fg-subtle">Approximation of {PLATFORMS[activePreview].label}</span>}
          </div>
          {draft.platforms.length > 1 && (
            <div className="mb-3 flex flex-wrap gap-1">
              {draft.platforms.map((p) => (
                <button key={p} type="button" onClick={() => setPreviewPlatform(p)} className={cn("rounded-lg p-1 transition-all", p === activePreview ? "bg-white/10 ring-1 ring-white/20" : "opacity-60 hover:opacity-100")} aria-label={`Preview on ${PLATFORMS[p].label}`}>
                  <PlatformGlyph platform={p} size={22} />
                </button>
              ))}
            </div>
          )}
          {activePreview ? (
            <PostPreview key={activePreview} platform={activePreview} text={composeText(draft, activePreview)} media={previewMedia} when={draft.scheduledAt} />
          ) : (
            <div className="glass grid h-72 place-items-center rounded-[var(--radius-lg)] p-6 text-center text-sm text-fg-muted">Pick a platform to see how the post will look.</div>
          )}
          {overLimit.length > 0 && (
            <p className="mt-3 flex items-start gap-1.5 text-xs text-danger">
              <AlertTriangle className="mt-px size-3.5 shrink-0" />
              Too long for {overLimit.map((c) => `${PLATFORMS[c.platform].label} (${c.length - c.limit} over)`).join(", ")}. Write a shorter custom version for {overLimit.length > 1 ? "them" : "it"}.
            </p>
          )}
        </aside>
      </div>

      {!locked && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30">
          <div className="mx-auto flex max-w-[1440px] items-center justify-end px-3 pb-3 sm:px-6 sm:pb-4 lg:px-8">
            <div className="glass-strong pointer-events-auto flex w-full items-center justify-between gap-1.5 rounded-2xl p-1.5 shadow-[0_20px_60px_-20px_rgb(0_0_0/0.8)] sm:w-auto sm:justify-start sm:gap-2 sm:p-2">
              <Button variant="ghost" className="flex-1 gap-1.5 px-2.5 sm:flex-none sm:gap-2 sm:px-4" loading={busy === "save"} disabled={pending} onClick={() => submit("save")}>
                <span className="sm:hidden">Save</span>
                <span className="hidden sm:inline">{isApproved ? "Save changes" : "Save draft"}</span>
              </Button>
              {canReview && (
                <Button className="flex-1 gap-1.5 px-2.5 sm:flex-none sm:gap-2 sm:px-4" loading={busy === "review"} disabled={pending} onClick={() => submit("review")}>
                  <Send />
                  <span className="sm:hidden">Review</span>
                  <span className="hidden sm:inline">Send for review</span>
                </Button>
              )}
              {!isApproved && (
                <Button variant="secondary" className="px-2.5 sm:px-4" loading={busy === "approve"} disabled={pending || !draft.scheduledAt} onClick={() => submit("approve")} title={draft.scheduledAt ? "Approve & schedule" : "Pick a date and time first"} aria-label="Approve & schedule">
                  <CalendarCheck2 />
                  <span className="hidden sm:inline">Approve &amp; schedule</span>
                </Button>
              )}
              <Button variant="primary" className="flex-1 gap-1.5 px-2.5 sm:flex-none sm:gap-2 sm:px-4" disabled={pending} onClick={() => setConfirmPublish(true)}>
                <Zap />
                <span className="sm:hidden">Publish</span>
                <span className="hidden sm:inline">Publish now</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      <Dialog open={confirmPublish} onOpenChange={setConfirmPublish}>
        <DialogContent size="sm">
          <DialogHeader icon={<Wand2 className="size-5" />} title="Publish right now?" description="This approves the post and sends it to every selected platform immediately." />
          <div className="flex flex-wrap gap-1.5">
            {draft.platforms.map((p) => (
              <span key={p} className="flex items-center gap-1.5 rounded-lg border border-border px-2 py-1 text-xs">
                <PlatformGlyph platform={p} size={16} />
                {PLATFORMS[p].label}
                {!connected.includes(p) && <span className="text-warning">· not connected</span>}
              </span>
            ))}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmPublish(false)}>Cancel</Button>
            <Button variant="primary" loading={busy === "publish"} onClick={() => submit("publish")}><Zap />Publish now</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function VariantTab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={cn("flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium transition-all", active ? "bg-white/[0.08] text-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]" : "text-fg-muted hover:text-fg")}>
      {children}
    </button>
  );
}

function VariantEditor({ platform, value, base, disabled, onChange }: { platform: PlatformId; value: string | undefined; base: string; disabled: boolean; onChange: (caption: string | undefined) => void }) {
  const label = PLATFORMS[platform].label;
  if (value === undefined) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border-strong px-6 py-8 text-center">
        <PlatformGlyph platform={platform} size={30} />
        <p className="text-[13px] text-fg-muted">{label} uses the base caption. Write a custom version to change tone, length or links just for {label}.</p>
        {!disabled && <Button size="sm" onClick={() => onChange(base)}>Write a {label} version</Button>}
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <Textarea value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} placeholder={`Custom caption for ${label}`} className="min-h-44 text-[14.5px]" autoFocus />
      {!disabled && <Button variant="ghost" size="xs" onClick={() => onChange(undefined)}><Undo2 />Use the base caption instead</Button>}
    </div>
  );
}

function Callout({ tone, icon, title, children }: { tone: "primary" | "warning"; icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className={cn("rounded-[var(--radius-lg)] border p-4", tone === "primary" ? "border-primary/25 bg-primary/[0.06]" : "border-warning/30 bg-warning/[0.06]")}>
      <p className={cn("mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase [&_svg]:size-3.5", tone === "primary" ? "text-[#b9b0ff]" : "text-warning")}>{icon}{title}</p>
      <p className="text-[13.5px] leading-relaxed whitespace-pre-wrap text-fg-muted">{children}</p>
    </div>
  );
}
