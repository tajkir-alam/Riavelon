"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useOnChange } from "@/lib/use-on-change";
import { Clapperboard, Plus, Search, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button, EmptyState, Field, Input, PageHeader, SegmentedControl } from "@/components/ui";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/dialog";
import { duplicateVideo, removeVideo, renameVideo } from "@/features/videos/actions";
import type { VideoSummaryDTO } from "@/features/videos/dto";
import { NewVideoDialog } from "./new-video-dialog";
import { VideoCard } from "./video-card";

type Filter = "all" | "riavelon" | "owner";

export function VideoGallery({ videos, openNew = false }: { videos: VideoSummaryDTO[]; openNew?: boolean }) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(openNew);
  const [renaming, setRenaming] = useState<VideoSummaryDTO | null>(null);
  const [deleting, setDeleting] = useState<VideoSummaryDTO | null>(null);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();

  const busy = videos.some((v) => v.renderStatus === "queued" || v.renderStatus === "rendering");
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(timer);
  }, [busy, router]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return videos.filter((v) => !removed.has(v.id) && (filter === "all" || v.createdBy === filter) && (!q || v.name.toLowerCase().includes(q)));
  }, [videos, removed, filter, query]);

  const duplicate = (video: VideoSummaryDTO) =>
    startTransition(async () => {
      const result = await duplicateVideo({ id: video.id });
      if (!result.ok) return void toast.error(result.error);
      toast.success("Video duplicated");
      router.refresh();
    });

  const confirmDelete = () => {
    if (!deleting) return;
    const target = deleting;
    startTransition(async () => {
      const result = await removeVideo({ id: target.id });
      if (!result.ok) return void toast.error(result.error);
      setRemoved((s) => new Set(s).add(target.id));
      setDeleting(null);
      toast.success(`Deleted “${target.name}”`);
    });
  };

  return (
    <>
      <PageHeader
        eyebrow="Output"
        title="Video Editor"
        description="Short-form videos Riavelon cuts for your channels, and your own edits. Everything renders to MP4 in the background."
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus /> New video
          </Button>
        }
      />

      {videos.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <SegmentedControl<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: `All ${videos.length - removed.size}` },
              { value: "riavelon", label: "By Riavelon" },
              { value: "owner", label: "By your team" },
            ]}
          />
          <div className="relative ml-auto w-full max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search videos" className="h-9 pl-9" />
          </div>
        </div>
      )}

      {visible.length ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {visible.map((video) => (
            <VideoCard key={video.id} video={video} onRename={() => setRenaming(video)} onDuplicate={() => duplicate(video)} onDelete={() => setDeleting(video)} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={videos.length ? <Search /> : <Clapperboard />}
          title={videos.length ? "No videos match" : "No videos yet"}
          description={
            videos.length
              ? "Try another filter or search."
              : "Pick a few clips or photos and Riavelon’s storyboard engine turns them into a branded, captioned short — or assign Riavelon a video and let it do the whole thing."
          }
          action={
            !videos.length && (
              <Button variant="primary" onClick={() => setCreating(true)}>
                <Sparkles /> Create your first video
              </Button>
            )
          }
        />
      )}

      <NewVideoDialog open={creating} onOpenChange={setCreating} />
      <RenameDialog video={renaming} onClose={() => setRenaming(null)} />

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent size="sm">
          <DialogHeader title="Delete this video?" description={`“${deleting?.name}” and its edit history will be removed. Rendered MP4s stay in Assets.`} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={pending} onClick={confirmDelete}>
              Delete video
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function RenameDialog({ video, onClose }: { video: VideoSummaryDTO | null; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(video?.name ?? "");
  const [pending, startTransition] = useTransition();
  useOnChange(video, (v) => setName(v?.name ?? ""));

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    if (!video) return;
    startTransition(async () => {
      const result = await renameVideo({ id: video.id, name });
      if (!result.ok) return void toast.error(result.error);
      onClose();
      router.refresh();
    });
  };

  return (
    <Dialog open={Boolean(video)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="sm">
        <DialogHeader title="Rename video" />
        <form onSubmit={save}>
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={120} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={pending} disabled={!name.trim()}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
