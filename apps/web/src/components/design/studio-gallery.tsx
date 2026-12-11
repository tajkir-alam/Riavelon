"use client";

/* eslint-disable @next/next/no-img-element */
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { Copy, KanbanSquare, MoreHorizontal, Palette, Pencil, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { createFromTemplate, DESIGN_TEMPLATES, getPreset } from "@riavelon/core/design";
import type { BrandKit } from "@riavelon/core/domain";
import { Badge, Button, EmptyState, Input, PageHeader, SegmentedControl } from "@/components/ui";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select } from "@/components/ui/select";
import { duplicateDesign, removeDesign, renameDesign } from "@/features/designs/actions";
import type { DesignCardDTO } from "@/features/designs/dto";
import { cn } from "@/lib/utils";
import { DesignThumb } from "./design-thumb";
import { NewDesignDialog } from "./new-design-dialog";

type Owner = "all" | "owner" | "riavelon";

export function StudioGallery({ designs, kit, openNew = false }: { designs: DesignCardDTO[]; kit: BrandKit; openNew?: boolean }) {
  const [creating, setCreating] = useState<{ open: boolean; template: string | null }>({ open: openNew, template: null });
  const [query, setQuery] = useState("");
  const [owner, setOwner] = useState<Owner>("all");
  const [group, setGroup] = useState("all");

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return designs.filter(
      (d) =>
        (owner === "all" || d.createdBy === owner) &&
        (group === "all" || getPreset(d.preset)?.group === group) &&
        (!q || d.name.toLowerCase().includes(q) || d.assignment?.title.toLowerCase().includes(q)),
    );
  }, [designs, query, owner, group]);

  const riavelonCount = designs.filter((d) => d.createdBy === "riavelon").length;

  return (
    <>
      <PageHeader
        eyebrow="Output"
        title="Design Studio"
        description="Posters, posts, stories and banners: yours and Riavelon’s, always on brand. Open any design to edit it, or export it for publishing."
        actions={
          <Button variant="primary" onClick={() => setCreating({ open: true, template: null })}>
            <Plus /> New design
          </Button>
        }
      />

      <QuickStart kit={kit} onPick={(template) => setCreating({ open: true, template })} />

      <div className="mt-10 mb-5 flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-[15px] font-semibold tracking-tight">
          Your designs <span className="ml-1 font-mono text-xs font-normal text-fg-subtle">{designs.length}</span>
        </h2>
        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search designs" className="h-9 pl-9" />
        </div>
        <SegmentedControl<Owner>
          size="sm"
          value={owner}
          onChange={setOwner}
          options={[
            { value: "all", label: "All" },
            { value: "owner", label: "By the team" },
            { value: "riavelon", label: `By Riavelon${riavelonCount ? ` · ${riavelonCount}` : ""}`, icon: <Sparkles /> },
          ]}
        />
        <Select
          size="sm"
          className="w-40"
          value={group}
          onValueChange={setGroup}
          options={[{ value: "all", label: "All formats" }, ...["Social", "Story & Reel", "Banner", "Print"].map((g) => ({ value: g, label: g }))]}
        />
      </div>

      {designs.length === 0 ? (
        <EmptyState
          icon={<Palette />}
          title="No designs yet"
          description="Start from a template above, or assign Riavelon a graphic and it will design one for you to review."
          action={<Button variant="primary" onClick={() => setCreating({ open: true, template: null })}><Plus /> New design</Button>}
        />
      ) : visible.length === 0 ? (
        <EmptyState icon={<Search />} title="Nothing matches" description="Try a different search or filter." />
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-5">
          {visible.map((design) => (
            <DesignCard key={design.id} design={design} kit={kit} />
          ))}
        </div>
      )}

      <NewDesignDialog open={creating.open} onOpenChange={(open) => setCreating((c) => ({ ...c, open }))} kit={kit} initialTemplate={creating.template} />
    </>
  );
}

function QuickStart({ kit, onPick }: { kit: BrandKit; onPick: (templateId: string) => void }) {
  const previews = useMemo(() => DESIGN_TEMPLATES.map((t) => ({ template: t, doc: createFromTemplate(t.id, "ig-square", {}, kit) })), [kit]);
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-[15px] font-semibold tracking-tight">Start from a template</h2>
        <span className="text-xs text-fg-subtle">{previews.length} layouts in your brand</span>
      </div>
      <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-3 [scrollbar-width:thin] sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        {previews.map(({ template, doc }) => (
          <button key={template.id} type="button" onClick={() => onPick(template.id)} className="group w-40 shrink-0 snap-start text-left">
            <div className="overflow-hidden rounded-xl ring-1 ring-border transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_18px_40px_-16px_rgb(139_124_255/0.55)] group-hover:ring-primary/50">
              <DesignThumb doc={doc} kit={kit} maxSize={320} />
            </div>
            <div className="mt-2 truncate text-[13px] font-medium text-fg">{template.name}</div>
            <div className="truncate text-[11px] text-fg-subtle capitalize">{template.category}</div>
          </button>
        ))}
      </div>
    </section>
  );
}

function DesignCard({ design, kit }: { design: DesignCardDTO; kit: BrandKit }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [name, setName] = useState(design.name);
  const preset = getPreset(design.preset);
  const href = `/studio/${design.id}`;

  const run = <T,>(task: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>, done: (data: T) => void) =>
    startTransition(async () => {
      const result = await task();
      if (!result.ok) toast.error(result.error);
      else done(result.data);
    });

  return (
    <article className={cn("group relative", pending && "pointer-events-none opacity-60")}>
      <Link href={href} className="glass block overflow-hidden rounded-[var(--radius-lg)] transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-[0_24px_60px_-24px_rgb(139_124_255/0.6)]">
        <div className="relative grid aspect-[4/3] place-items-center overflow-hidden bg-black/25 p-5">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_120%,rgb(139_124_255/0.18),transparent_60%)] opacity-0 transition-opacity group-hover:opacity-100" />
          <div className="relative max-h-full max-w-full shadow-[0_12px_30px_-10px_rgb(0_0_0/0.8)]" style={{ aspectRatio: `${design.width} / ${design.height}`, height: design.height >= design.width ? "100%" : undefined, width: design.width > design.height ? "100%" : undefined }}>
            {design.document ? (
              <DesignThumb doc={design.document} kit={kit} alt={design.name} className="size-full" />
            ) : (
              <img src={design.renderUrl!} alt={design.name} loading="lazy" className="bg-checker size-full object-contain" />
            )}
          </div>
          {design.createdBy === "riavelon" && (
            <Badge tone="primary" className="absolute top-3 left-3 backdrop-blur">
              <Sparkles /> Riavelon
            </Badge>
          )}
        </div>
        <div className="border-t border-border px-4 py-3">
          <div className="truncate pr-8 text-sm font-medium text-fg">{design.name}</div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-fg-subtle">
            <span className="truncate">{preset?.label ?? "Custom size"}</span>
            <span>·</span>
            <span suppressHydrationWarning className="shrink-0">{formatDistanceToNow(new Date(design.updatedAt), { addSuffix: true })}</span>
          </div>
          {design.assignment && (
            <div className="mt-2 flex items-center gap-1 truncate text-[11px] text-accent">
              <KanbanSquare className="size-3 shrink-0" /> #{design.assignment.number} · <span className="truncate">{design.assignment.title}</span>
            </div>
          )}
        </div>
      </Link>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label="Design actions" className="absolute right-2.5 bottom-[18px] rounded-lg p-1.5 text-fg-subtle transition-colors hover:bg-surface-hover hover:text-fg">
            <MoreHorizontal className="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={() => router.push(href)}><Palette /> Open editor</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setRenaming(true)}><Pencil /> Rename</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => run(() => duplicateDesign({ id: design.id }), ({ id }) => { toast.success("Design duplicated"); router.push(`/studio/${id}`); })}><Copy /> Duplicate</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem destructive onSelect={() => setDeleting(true)}><Trash2 /> Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={renaming} onOpenChange={setRenaming}>
        <DialogContent size="sm">
          <DialogHeader title="Rename design" />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(() => renameDesign({ id: design.id, name }), () => { setRenaming(false); router.refresh(); });
            }}
          >
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setRenaming(false)}>Cancel</Button>
              <Button type="submit" variant="primary" loading={pending}>Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deleting} onOpenChange={setDeleting}>
        <DialogContent size="sm">
          <DialogHeader title={`Delete “${design.name}”?`} description={design.assignment ? `It is a deliverable of assignment #${design.assignment.number}. Posts that use its rendered image keep working.` : "This can’t be undone. Rendered images in Assets are kept."} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleting(false)}>Cancel</Button>
            <Button variant="danger" loading={pending} onClick={() => run(() => removeDesign({ id: design.id }), () => { setDeleting(false); toast.success("Design deleted"); router.refresh(); })}>
              <Trash2 /> Delete design
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </article>
  );
}

