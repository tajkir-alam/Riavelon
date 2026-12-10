"use client";

import { useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { toast } from "sonner";
import { Circle, Eye, EyeOff, GripVertical, Image as ImageIcon, Lock, Shapes, Square, Type, Unlock } from "lucide-react";
import { createFromTemplate, decor, DESIGN_TEMPLATES, getPreset, resolveColor, type DesignDocument, type DesignElement, type DesignPreset } from "@riavelon/core/design";
import type { BrandKit } from "@riavelon/core/domain";
import { AssetPicker } from "@/components/assets/asset-picker";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn, truncate } from "@/lib/utils";
import { DesignThumb } from "../design-thumb";
import { newElementId, useEditor } from "./store";

const base = (doc: DesignDocument, width: number, height: number) => ({
  id: newElementId(),
  x: Math.round((doc.width - width) / 2),
  y: Math.round((doc.height - height) / 2),
  width: Math.round(width),
  height: Math.round(height),
  rotation: 0,
  opacity: 1,
});

const TEXT_PRESETS = [
  { label: "Heading", sample: "Add a heading", family: "$heading", weight: 800, size: 0.085, spacing: -0.02, className: "text-xl font-extrabold" },
  { label: "Subheading", sample: "Add a subheading", family: "$heading", weight: 600, size: 0.05, spacing: -0.01, className: "text-base font-semibold" },
  { label: "Body", sample: "Add body text", family: "$body", weight: 400, size: 0.032, spacing: 0, className: "text-sm" },
  { label: "Label", sample: "ADD A LABEL", family: "$body", weight: 700, size: 0.024, spacing: 0.16, className: "text-[11px] font-bold tracking-[0.16em]" },
] as const;

const DECORATIONS = [
  { name: "Sparkle", markup: decor.sparkle("$accent"), w: 1, h: 1 },
  { name: "Dot grid", markup: decor.dots(8, 8, "$primary"), w: 1, h: 1 },
  { name: "Rings", markup: decor.rings(6, "$primary", 2), w: 1, h: 1 },
  { name: "Stars", markup: decor.stars(5, "#FFB547"), w: 5.67, h: 1 },
  { name: "Arrow", markup: decor.arrow("$primary"), w: 2.5, h: 1 },
  { name: "Wave", markup: decor.wave("$accent"), w: 10, h: 1 },
  { name: "Quote", markup: decor.quote("$primary"), w: 1.25, h: 1 },
  { name: "Confetti", markup: decor.confetti(7, ["$primary", "$accent", "$secondary", "#FFD166"], 1, 40), w: 1, h: 1 },
];

export function LeftPanel({ kit, presetId }: { kit: BrandKit; presetId: string }) {
  return (
    <aside className="flex w-[280px] shrink-0 flex-col border-r border-border bg-bg-elevated/70 backdrop-blur-xl">
      <Tabs defaultValue="insert" className="flex min-h-0 flex-1 flex-col">
        <div className="border-b border-border p-3">
          <TabsList className="w-full [&>button]:flex-1 [&>button]:justify-center">
            <TabsTrigger value="insert">Insert</TabsTrigger>
            <TabsTrigger value="layers">Layers</TabsTrigger>
            <TabsTrigger value="templates">Templates</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="insert" className="min-h-0 flex-1 overflow-y-auto"><InsertPanel kit={kit} /></TabsContent>
        <TabsContent value="layers" className="min-h-0 flex-1 overflow-y-auto"><LayersPanel /></TabsContent>
        <TabsContent value="templates" className="min-h-0 flex-1 overflow-y-auto"><TemplatesPanel kit={kit} presetId={presetId} /></TabsContent>
      </Tabs>
    </aside>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-border p-4 last:border-b-0">
      <h3 className="label-mono mb-3">{title}</h3>
      {children}
    </div>
  );
}

function Tile({ onClick, children, label, className }: { onClick: () => void; children: React.ReactNode; label: string; className?: string }) {
  return (
    <button type="button" onClick={onClick} title={label} className={cn("group flex flex-col items-center gap-1.5 rounded-xl border border-border bg-white/[0.025] p-2.5 text-[11px] text-fg-muted transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary/[0.06] hover:text-fg", className)}>
      {children}
      <span className="truncate">{label}</span>
    </button>
  );
}

function InsertPanel({ kit }: { kit: BrandKit }) {
  const { doc, addElements } = useEditor(useShallow((s) => ({ doc: s.doc, addElements: s.addElements })));
  const [picking, setPicking] = useState(false);
  const short = Math.min(doc.width, doc.height);

  const addText = (preset: (typeof TEXT_PRESETS)[number]) => {
    const fontSize = Math.round(short * preset.size);
    addElements([
      {
        ...base(doc, doc.width * 0.8, fontSize * 1.3),
        type: "text",
        name: preset.label,
        text: preset.label === "Label" ? "LABEL" : preset.sample.replace("Add ", "Your "),
        fontFamily: preset.family,
        fontSize,
        fontWeight: preset.weight,
        fill: "$dark",
        align: "center",
        lineHeight: preset.label === "Body" ? 1.4 : 1.1,
        letterSpacing: preset.spacing,
        uppercase: preset.label === "Label",
        verticalAlign: "top",
      },
    ]);
  };

  const addShape = (kind: "rect" | "rounded" | "circle" | "pill" | "line" | "glow") => {
    const s = short * 0.36;
    const shapes: Record<typeof kind, DesignElement> = {
      rect: { ...base(doc, s, s), type: "rect", name: "Rectangle", fill: "$primary" },
      rounded: { ...base(doc, s, s), type: "rect", name: "Rounded rectangle", fill: "$primary", radius: s * 0.12 },
      circle: { ...base(doc, s, s), type: "ellipse", name: "Circle", fill: "$accent" },
      pill: { ...base(doc, s * 1.4, s * 0.3), type: "rect", name: "Pill", fill: "$dark", radius: s * 0.15 },
      line: { ...base(doc, s * 1.4, Math.max(2, short * 0.006)), type: "rect", name: "Line", fill: "$dark" },
      glow: { ...base(doc, s * 1.6, s * 1.6), type: "ellipse", name: "Glow", fill: { type: "radial", angle: 0, stops: [{ offset: 0, color: "$primary@0.6" }, { offset: 1, color: "$primary@0" }] } },
    };
    addElements([shapes[kind]]);
  };

  const addSvg = (item: (typeof DECORATIONS)[number]) => {
    const h = (short * 0.3) / Math.max(1, item.w / 2);
    addElements([{ ...base(doc, h * item.w, h * item.h), type: "svg", name: item.name, markup: item.markup }]);
  };

  return (
    <>
      <Group title="Text">
        <div className="space-y-1.5">
          {TEXT_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => addText(preset)}
              className={cn("w-full rounded-xl border border-border bg-white/[0.025] px-3 py-2.5 text-left text-fg transition-all hover:border-primary/40 hover:bg-primary/[0.06]", preset.className)}
              style={{ fontFamily: preset.family === "$heading" ? kit.fonts.heading : kit.fonts.body }}
            >
              {preset.sample}
            </button>
          ))}
        </div>
      </Group>
      <Group title="Media">
        <div className="grid grid-cols-2 gap-2">
          <Tile label="Image" onClick={() => setPicking(true)}><ImageIcon className="size-5 text-primary" /></Tile>
          <Tile
            label={kit.logoAssetId ? "Brand logo" : "No logo yet"}
            className={cn(!kit.logoAssetId && "pointer-events-none opacity-45")}
            onClick={() => addElements([{ ...base(doc, short * 0.3, short * 0.12), type: "image", name: "Logo", assetId: "$logo", fit: "contain" }])}
          >
            {kit.logoAssetId ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/assets/${kit.logoAssetId}`} alt="" className="h-5 max-w-full object-contain" />
            ) : (
              <Type className="size-5" />
            )}
          </Tile>
        </div>
      </Group>
      <Group title="Shapes">
        <div className="grid grid-cols-3 gap-2">
          <Tile label="Square" onClick={() => addShape("rect")}><Square className="size-5 fill-primary/40 text-primary" /></Tile>
          <Tile label="Rounded" onClick={() => addShape("rounded")}><span className="size-5 rounded-md bg-primary/60" /></Tile>
          <Tile label="Circle" onClick={() => addShape("circle")}><Circle className="size-5 fill-accent/40 text-accent" /></Tile>
          <Tile label="Pill" onClick={() => addShape("pill")}><span className="h-2.5 w-6 rounded-full bg-fg/70" /></Tile>
          <Tile label="Line" onClick={() => addShape("line")}><span className="h-0.5 w-6 bg-fg/70" /></Tile>
          <Tile label="Glow" onClick={() => addShape("glow")}><span className="size-5 rounded-full bg-[radial-gradient(circle,var(--primary),transparent_70%)]" /></Tile>
        </div>
      </Group>
      <Group title="Decorations">
        <div className="grid grid-cols-4 gap-2">
          {DECORATIONS.map((item) => (
            <button
              key={item.name}
              type="button"
              title={item.name}
              onClick={() => addSvg(item)}
              className="grid aspect-square place-items-center rounded-xl border border-border bg-white/[0.025] p-2 transition-all hover:-translate-y-0.5 hover:border-primary/40 [&_svg]:h-auto [&_svg]:max-h-full [&_svg]:w-full"
              dangerouslySetInnerHTML={{ __html: resolveColor(item.markup, kit.colors) }}
            />
          ))}
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-fg-subtle"><Shapes className="size-3.5" /> Colors follow your brand kit.</p>
      </Group>
      <AssetPicker
        open={picking}
        onOpenChange={setPicking}
        kinds={["image"]}
        title="Add an image"
        onSelect={([asset]) => {
          if (!asset) return;
          const ratio = asset.width && asset.height ? asset.width / asset.height : 1;
          const max = short * 0.6;
          const w = ratio >= 1 ? max : max * ratio;
          addElements([{ ...base(doc, w, w / ratio), type: "image", name: truncate(asset.name, 40), assetId: asset.id, fit: "cover" }]);
        }}
      />
    </>
  );
}

const TYPE_ICON = { text: Type, rect: Square, ellipse: Circle, image: ImageIcon, svg: Shapes } as const;

function layerName(el: DesignElement) {
  if (el.type === "text") return el.name && el.name !== "Headline" ? `${el.name} · ${truncate(el.text, 24)}` : truncate(el.text || "Empty text", 34);
  return el.name ?? { rect: "Rectangle", ellipse: "Ellipse", image: "Image", svg: "Decoration" }[el.type];
}

function LayersPanel() {
  const { elements, selection, select, updateElement, reorder } = useEditor(
    useShallow((s) => ({ elements: s.doc.elements, selection: s.selection, select: s.select, updateElement: s.updateElement, reorder: s.reorder })),
  );
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const layers = useMemo(() => elements.map((el, index) => ({ el, index })).reverse(), [elements]);

  if (!elements.length) return <p className="p-6 text-center text-xs text-fg-subtle">Nothing here yet. Add text, shapes or images from Insert.</p>;

  return (
    <ul className="space-y-0.5 p-2">
      {layers.map(({ el, index }) => {
        const Icon = TYPE_ICON[el.type];
        const active = selection.includes(el.id);
        return (
          <li
            key={el.id}
            draggable={renaming !== el.id}
            onDragStart={(e) => {
              setDragging(el.id);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(index);
            }}
            onDragEnd={() => {
              setDragging(null);
              setOver(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragging) reorder(dragging, index);
              setDragging(null);
              setOver(null);
            }}
            onClick={(e) => select(e.shiftKey || e.metaKey || e.ctrlKey ? (active ? selection.filter((id) => id !== el.id) : [...selection, el.id]) : [el.id])}
            className={cn(
              "group flex h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-[13px] text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg",
              active && "bg-primary/15 text-fg ring-1 ring-primary/30",
              dragging === el.id && "opacity-40",
              over === index && dragging !== el.id && "ring-1 ring-accent/60",
              el.hidden && "opacity-50",
            )}
          >
            <GripVertical className="size-3.5 shrink-0 cursor-grab text-fg-subtle opacity-0 group-hover:opacity-100" />
            <Icon className="size-3.5 shrink-0" />
            {renaming === el.id ? (
              <input
                autoFocus
                defaultValue={el.name ?? ""}
                onClick={(e) => e.stopPropagation()}
                onBlur={(e) => {
                  updateElement(el.id, { name: e.target.value.trim() || undefined });
                  setRenaming(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                  if (e.key === "Escape") setRenaming(null);
                }}
                className="h-6 min-w-0 flex-1 rounded border border-primary/50 bg-transparent px-1 text-[13px] text-fg outline-none"
              />
            ) : (
              <span className="min-w-0 flex-1 truncate" onDoubleClick={() => setRenaming(el.id)}>{layerName(el)}</span>
            )}
            <button type="button" aria-label={el.locked ? "Unlock" : "Lock"} onClick={(e) => { e.stopPropagation(); updateElement(el.id, { locked: !el.locked }); }} className={cn("rounded p-0.5 hover:text-fg", !el.locked && "opacity-0 group-hover:opacity-100")}>
              {el.locked ? <Lock className="size-3.5" /> : <Unlock className="size-3.5" />}
            </button>
            <button type="button" aria-label={el.hidden ? "Show" : "Hide"} onClick={(e) => { e.stopPropagation(); updateElement(el.id, { hidden: !el.hidden }); }} className={cn("rounded p-0.5 hover:text-fg", !el.hidden && "opacity-0 group-hover:opacity-100")}>
              {el.hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function TemplatesPanel({ kit, presetId }: { kit: BrandKit; presetId: string }) {
  const { doc, commit } = useEditor(useShallow((s) => ({ doc: s.doc, commit: s.commit })));
  const known = getPreset(presetId);
  const size: DesignPreset = known && known.width === doc.width && known.height === doc.height ? known : { id: "custom", label: "Custom", group: "Social", width: doc.width, height: doc.height };
  const previews = useMemo(
    () => DESIGN_TEMPLATES.map((t) => ({ template: t, doc: createFromTemplate(t.id, size, {}, kit) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [doc.width, doc.height, kit, presetId],
  );
  return (
    <div className="space-y-3 p-4">
      <p className="text-xs leading-relaxed text-fg-muted">Start over from a layout. Your brand colors, fonts and logo are applied automatically. You can undo this.</p>
      <div className="grid grid-cols-2 gap-2.5">
        {previews.map(({ template, doc: preview }) => (
          <button
            key={template.id}
            type="button"
            onClick={() => {
              commit(preview);
              toast.success(`Applied “${template.name}”`, { description: "Press Ctrl+Z to undo." });
            }}
            className="group overflow-hidden rounded-xl border border-border text-left transition-all hover:-translate-y-0.5 hover:border-primary/50"
          >
            <DesignThumb doc={preview} kit={kit} maxSize={280} />
            <div className="truncate px-2 py-1.5 text-[11px] text-fg-muted group-hover:text-fg">{template.name}</div>
          </button>
        ))}
      </div>
    </div>
  );
}
