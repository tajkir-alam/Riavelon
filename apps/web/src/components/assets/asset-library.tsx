"use client";

/* eslint-disable @next/next/no-img-element */
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileAudio, Film, ImageIcon, LayoutGrid, Search, Sparkles, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { Badge, Button, EmptyState, Field, Input, SegmentedControl } from "@/components/ui";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { removeAsset, renameAsset } from "@/features/assets/actions";
import type { AssetDTO } from "@/features/assets/dto";
import { formatBytes, formatDuration } from "@/lib/utils";
import { AssetPicker, UploadPane } from "./asset-picker";
import { AssetThumb } from "./asset-thumb";

type Filter = "all" | AssetDTO["kind"];

const ORIGIN_LABEL: Record<AssetDTO["origin"], string> = { upload: "Upload", stock: "Stock", generated: "AI image", render: "Render" };

export function AssetLibrary({ initial, openUpload }: { initial: AssetDTO[]; openUpload: boolean }) {
  const router = useRouter();
  const [assets, setAssets] = useState(initial);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [preview, setPreview] = useState<AssetDTO | null>(null);
  const [uploadOpen, setUploadOpen] = useState(openUpload);
  const [stockOpen, setStockOpen] = useState(false);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assets.filter((a) => (filter === "all" || a.kind === filter) && (!q || a.name.toLowerCase().includes(q) || a.tags.some((t) => t.toLowerCase().includes(q))));
  }, [assets, filter, query]);

  const add = (asset: AssetDTO) => setAssets((list) => (list.some((a) => a.id === asset.id) ? list : [asset, ...list]));

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <SegmentedControl
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All", icon: <LayoutGrid /> },
            { value: "image", label: "Images", icon: <ImageIcon /> },
            { value: "video", label: "Videos", icon: <Film /> },
            { value: "audio", label: "Audio", icon: <FileAudio /> },
          ]}
        />
        <div className="relative w-full max-w-xs">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or tag" className="h-9 pl-9" />
        </div>
        <div className="ml-auto flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setStockOpen(true)}><Sparkles className="text-accent" />Free stock</Button>
          <Button variant="primary" size="sm" onClick={() => setUploadOpen(true)}><Upload />Upload</Button>
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<ImageIcon />}
          title={assets.length ? "No matches" : "Your library is empty"}
          description={assets.length ? "Try another filter or search." : "Upload product photos, logos, clips and music. Riavelon uses them in designs and videos."}
          action={!assets.length && <Button variant="primary" onClick={() => setUploadOpen(true)}><Upload />Upload files</Button>}
        />
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 2xl:grid-cols-6">
          {visible.map((asset) => (
            <button key={asset.id} onClick={() => setPreview(asset)} className="group glass overflow-hidden rounded-2xl text-left transition hover:-translate-y-0.5 hover:border-border-strong">
              <AssetThumb asset={asset} className="aspect-[4/3]" />
              <div className="p-3">
                <p className="truncate text-[13px] font-medium">{asset.name}</p>
                <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-fg-subtle">
                  <span>{ORIGIN_LABEL[asset.origin]}</span>·
                  <span>{asset.width && asset.height ? `${asset.width}×${asset.height}` : asset.duration ? formatDuration(asset.duration) : formatBytes(asset.size)}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent size="lg">
          <DialogHeader title="Upload to your library" description="Files go straight to secure storage. Riavelon can use them right away." icon={<Upload className="size-5" />} />
          <UploadPane onUploaded={(a) => { add(a); router.refresh(); }} />
        </DialogContent>
      </Dialog>

      <AssetPicker open={stockOpen} onOpenChange={setStockOpen} kinds={["image", "video"]} title="Import free stock media" onSelect={(list) => list.forEach(add)} />

      <AssetPreview asset={preview} onClose={() => setPreview(null)} onChange={(a) => { setAssets((list) => list.map((x) => (x.id === a.id ? a : x))); setPreview(a); }} onDelete={(id) => { setAssets((list) => list.filter((a) => a.id !== id)); setPreview(null); }} />
    </>
  );
}

function AssetPreview({ asset, onClose, onChange, onDelete }: { asset: AssetDTO | null; onClose: () => void; onChange: (a: AssetDTO) => void; onDelete: (id: string) => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  return (
    <Dialog open={!!asset} onOpenChange={(o) => { if (!o) { onClose(); setConfirm(false); } else if (asset) setName(asset.name); }}>
      {asset && (
        <DialogContent size="xl" onOpenAutoFocus={() => setName(asset.name)}>
          <DialogHeader title={asset.name} description={`${ORIGIN_LABEL[asset.origin]} · added ${format(new Date(asset.createdAt), "PP")}`} />
          <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
            <div className="overflow-hidden rounded-2xl bg-checker ring-1 ring-white/10">
              {asset.kind === "image" && <img src={asset.url} alt={asset.name} className="max-h-[60dvh] w-full object-contain" />}
              {asset.kind === "video" && <video src={asset.url} controls className="max-h-[60dvh] w-full" />}
              {asset.kind === "audio" && <div className="p-8"><audio src={asset.url} controls className="w-full" /></div>}
            </div>
            <div className="flex flex-col gap-4">
              <Field label="Name">
                <Input value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <Meta label="Type" value={asset.mime} />
                <Meta label="Size" value={formatBytes(asset.size)} />
                {asset.width && asset.height ? <Meta label="Dimensions" value={`${asset.width}×${asset.height}`} /> : null}
                {asset.duration ? <Meta label="Duration" value={formatDuration(asset.duration)} /> : null}
              </div>
              {asset.attribution && <Badge tone="accent" className="w-fit">{asset.attribution}</Badge>}
              <div className="mt-auto flex flex-col gap-2">
                <Button
                  disabled={name.trim() === asset.name || !name.trim()}
                  loading={busy}
                  onClick={async () => {
                    setBusy(true);
                    const res = await renameAsset({ id: asset.id, name });
                    setBusy(false);
                    if (res.ok && res.data) { onChange(res.data); toast.success("Renamed"); } else if (!res.ok) toast.error(res.error);
                  }}
                >Save name</Button>
                <Button variant="outline" asChild><a href={`${asset.url}?download=1`}><Download />Download</a></Button>
                <Button
                  variant="danger"
                  onClick={async () => {
                    if (!confirm) return setConfirm(true);
                    const res = await removeAsset({ id: asset.id });
                    if (res.ok) { onDelete(asset.id); toast.success("Deleted"); } else toast.error(res.error);
                  }}
                ><Trash2 />{confirm ? "Click again to delete" : "Delete"}</Button>
              </div>
            </div>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-white/[0.02] p-2.5">
      <div className="label-mono text-[10px]">{label}</div>
      <div className="mt-1 truncate text-fg">{value}</div>
    </div>
  );
}
