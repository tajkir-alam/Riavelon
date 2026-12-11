"use client";

/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useOnChange } from "@/lib/use-on-change";
import { Check, Loader2, Search, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button, EmptyState, Input } from "@/components/ui";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fetchAssets, importStockMedia, searchStockMedia } from "@/features/assets/actions";
import type { AssetDTO } from "@/features/assets/dto";
import type { StockItem } from "@riavelon/core/integrations/pexels";
import { ACCEPTED_MEDIA, describeLimits, getUploadLimits, oversizeReason, uploadFile, type UploadLimits } from "@/lib/upload";
import { cn } from "@/lib/utils";
import { AssetThumb } from "./asset-thumb";

type Kind = AssetDTO["kind"];

export function AssetPicker({ open, onOpenChange, kinds = ["image", "video", "audio"], multiple = false, onSelect, title = "Choose media" }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kinds?: Kind[];
  multiple?: boolean;
  onSelect: (assets: AssetDTO[]) => void;
  title?: string;
}) {
  const [selected, setSelected] = useState<AssetDTO[]>([]);
  const [tab, setTab] = useState("library");

  useOnChange(open, (isOpen) => isOpen && setSelected([]));

  const toggle = (asset: AssetDTO) => {
    if (!multiple) {
      onSelect([asset]);
      onOpenChange(false);
      return;
    }
    setSelected((s) => (s.some((a) => a.id === asset.id) ? s.filter((a) => a.id !== asset.id) : [...s, asset]));
  };

  const stockKinds = kinds.filter((k): k is "image" | "video" => k !== "audio");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="full" className="flex h-[min(760px,88dvh)] flex-col">
        <DialogHeader title={title} description="Pick from your library, upload new files, or import free stock media." />
        <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col">
          <TabsList className="self-start">
            <TabsTrigger value="library">Library</TabsTrigger>
            <TabsTrigger value="upload">Upload</TabsTrigger>
            {stockKinds.length > 0 && <TabsTrigger value="stock">Stock (Pexels)</TabsTrigger>}
          </TabsList>
          <TabsContent value="library" className="mt-4 min-h-0 flex-1 overflow-y-auto">
            <Library kinds={kinds} selected={selected} onToggle={toggle} />
          </TabsContent>
          <TabsContent value="upload" className="mt-4 min-h-0 flex-1">
            <UploadPane onUploaded={(a) => { toggle(a); if (multiple) setTab("library"); }} />
          </TabsContent>
          {stockKinds.length > 0 && (
            <TabsContent value="stock" className="mt-4 min-h-0 flex-1 overflow-y-auto">
              <StockPane kinds={stockKinds} onImported={toggle} />
            </TabsContent>
          )}
        </Tabs>
        {multiple && (
          <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
            <span className="text-[13px] text-fg-muted">{selected.length} selected</span>
            <Button variant="primary" disabled={!selected.length} onClick={() => { onSelect(selected); onOpenChange(false); }}>Use selected</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Library({ kinds, selected, onToggle }: { kinds: Kind[]; selected: AssetDTO[]; onToggle: (a: AssetDTO) => void }) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<AssetDTO[] | null>(null);

  const load = useCallback(async () => {
    const results = await Promise.all(kinds.map((kind) => fetchAssets({ kind, query: query || undefined })));
    const merged = results.flatMap((r) => (r.ok ? r.data : [])).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    setItems(merged);
  }, [kinds, query]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <div>
      <div className="relative mb-4 max-w-sm">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your library" className="pl-9" />
      </div>
      {!items ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">{Array.from({ length: 10 }, (_, i) => <div key={i} className="shimmer aspect-square rounded-xl" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState title="Nothing here yet" description="Upload files or import stock media." />
      ) : (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-6">
          {items.map((asset) => {
            const isSelected = selected.some((s) => s.id === asset.id);
            return (
              <button key={asset.id} onClick={() => onToggle(asset)} className={cn("group relative overflow-hidden rounded-xl text-left ring-1 ring-white/10 transition hover:ring-white/30", isSelected && "ring-2 ring-primary")}>
                <AssetThumb asset={asset} className="aspect-square" />
                <span className="block truncate bg-black/30 px-2 py-1.5 text-[11px] text-fg-muted">{asset.name}</span>
                {isSelected && <span className="absolute top-2 right-2 grid size-5 place-items-center rounded-full bg-primary"><Check className="size-3 text-white" /></span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function UploadPane({ onUploaded, compact }: { onUploaded: (asset: AssetDTO) => void; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [limits, setLimits] = useState<UploadLimits | null>(null);

  useEffect(() => {
    let live = true;
    getUploadLimits().then((l) => live && setLimits(l));
    return () => {
      live = false;
    };
  }, []);

  async function handle(files: FileList | File[]) {
    for (const file of Array.from(files)) {
      const tooBig = oversizeReason(file, limits);
      if (tooBig) {
        toast.error(tooBig);
        continue;
      }
      setProgress((p) => ({ ...p, [file.name]: 0 }));
      try {
        const asset = await uploadFile(file, (f) => setProgress((p) => ({ ...p, [file.name]: f })));
        onUploaded(asset);
        toast.success(`Uploaded ${file.name}`);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : `Could not upload ${file.name}`);
      } finally {
        setProgress(({ [file.name]: _, ...rest }) => rest);
      }
    }
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files); }}
      onClick={() => input.current?.click()}
      className={cn(
        "flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong text-center transition-colors hover:border-primary/50 hover:bg-primary/5",
        compact ? "px-4 py-6" : "h-full min-h-64 px-6 py-12",
        drag && "border-primary bg-primary/10",
      )}
    >
      <input ref={input} type="file" multiple accept={ACCEPTED_MEDIA} className="hidden" onChange={(e) => e.target.files && handle(e.target.files)} />
      <div className="mb-3 grid size-12 place-items-center rounded-2xl bg-aurora-soft ring-1 ring-white/10"><Upload className="size-5 text-primary" /></div>
      <p className="text-sm font-medium">Drop files here or click to browse</p>
      <p className="mt-1 text-xs text-fg-subtle">{limits ? describeLimits(limits) : "Images, videos and audio"}</p>
      {Object.entries(progress).map(([name, f]) => (
        <div key={name} className="mt-3 w-full max-w-sm text-left">
          <div className="mb-1 flex justify-between text-xs text-fg-muted"><span className="truncate">{name}</span><span>{Math.round(f * 100)}%</span></div>
          <div className="h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-aurora transition-all" style={{ width: `${f * 100}%` }} /></div>
        </div>
      ))}
    </div>
  );
}

function StockPane({ kinds, onImported }: { kinds: ("image" | "video")[]; onImported: (a: AssetDTO) => void }) {
  const [kind, setKind] = useState(kinds[0]);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<StockItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const search = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (query.trim().length < 2) return;
    start(async () => {
      const res = await searchStockMedia({ kind, query });
      if (res.ok) { setItems(res.data); setError(null); } else setError(res.error);
    });
  };

  async function importItem(item: StockItem) {
    setImporting(item.id);
    const res = await importStockMedia(item);
    setImporting(null);
    if (res.ok) { toast.success("Added to your library"); onImported(res.data); } else toast.error(res.error);
  }

  return (
    <div>
      <form onSubmit={search} className="mb-4 flex gap-2">
        {kinds.length > 1 && (
          <div className="flex rounded-xl border border-border p-0.5">
            {kinds.map((k) => (
              <button key={k} type="button" onClick={() => setKind(k)} className={cn("rounded-lg px-3 text-[13px] capitalize", kind === k ? "bg-white/10 text-fg" : "text-fg-muted")}>{k === "image" ? "Photos" : "Videos"}</button>
            ))}
          </div>
        )}
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. latte art morning light" className="max-w-md" />
        <Button type="submit" loading={pending}>Search</Button>
      </form>
      {error && <p className="mb-3 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-[13px] text-warning">{error}</p>}
      <div className="columns-2 gap-3 sm:columns-4">
        {items.map((item) => (
          <button key={item.id} onClick={() => importItem(item)} disabled={!!importing} className="group relative mb-3 block w-full overflow-hidden rounded-xl ring-1 ring-white/10 transition hover:ring-primary/60">
            <img src={item.previewUrl} alt={item.alt} className="w-full" loading="lazy" />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 pt-6 pb-1.5 text-left text-[10px] text-white/80 opacity-0 transition group-hover:opacity-100">{item.author}</span>
            {importing === item.id && <span className="absolute inset-0 grid place-items-center bg-black/60"><Loader2 className="size-5 animate-spin" /></span>}
          </button>
        ))}
      </div>
      {!items.length && !error && <p className="py-10 text-center text-sm text-fg-subtle">Search millions of free photos and videos. Imports keep the photographer credit.</p>}
    </div>
  );
}
