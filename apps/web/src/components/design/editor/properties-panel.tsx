"use client";

import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDownToLine,
  ArrowUpToLine,
  BringToFront,
  CaseUpper,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  ImageIcon,
  Italic,
  LayoutTemplate,
  Lock,
  RefreshCcw,
  SendToBack,
  Trash2,
  Underline,
  Unlock,
} from "lucide-react";
import {
  DESIGN_PRESETS,
  FONT_FAMILIES,
  fillSlots,
  fontWeights,
  getPreset,
  getTemplate,
  nearestWeight,
  rebuildDesign,
  resolveFont,
  type DesignDocument,
  type DesignElement,
  type ImageElement,
  type Shadow,
  type ShapeElement,
  type TextElement,
} from "@riavelon/core/design";
import type { BrandKit } from "@riavelon/core/domain";
import { AssetPicker } from "@/components/assets/asset-picker";
import { Button, Input, SegmentedControl, Textarea } from "@/components/ui";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ColorInput, FillInput, IconToggle, NumberInput, Row, Section, SliderRow } from "./controls";
import { selectedElements, useEditor, type ElementPatch } from "./store";

const WEIGHT_NAMES: Record<number, string> = { 400: "Regular", 500: "Medium", 600: "Semibold", 700: "Bold", 800: "Extra bold" };

export function PropertiesPanel({ kit, onPresetChange }: { kit: BrandKit; onPresetChange: (preset: string) => void }) {
  const selected = useEditor(useShallow(selectedElements));
  return (
    <aside className="flex w-[300px] shrink-0 flex-col overflow-y-auto border-l border-border bg-bg-elevated/70 backdrop-blur-xl">
      {selected.length === 0 && <DocumentProperties kit={kit} onPresetChange={onPresetChange} />}
      {selected.length === 1 && <ElementProperties key={selected[0].id} el={selected[0]} kit={kit} />}
      {selected.length > 1 && <MultiProperties elements={selected} />}
    </aside>
  );
}

function useUpdate(id: string) {
  const updateElement = useEditor((s) => s.updateElement);
  return (patch: ElementPatch, key?: string) => updateElement(id, patch, key ? `${id}:${key}` : undefined);
}

function ElementProperties({ el, kit }: { el: DesignElement; kit: BrandKit }) {
  const update = useUpdate(el.id);
  const { removeElements, duplicate, arrange, doc } = useEditor(useShallow((s) => ({ removeElements: s.removeElements, duplicate: s.duplicate, arrange: s.arrange, doc: s.doc })));
  const typeLabel = { text: "Text", rect: "Rectangle", ellipse: "Ellipse", image: "Image", svg: "Decoration" }[el.type];

  return (
    <>
      <Section
        title={typeLabel}
        action={
          <div className="flex items-center gap-0.5">
            <IconToggle label={el.hidden ? "Show" : "Hide"} active={el.hidden} onClick={() => update({ hidden: !el.hidden })}>{el.hidden ? <EyeOff /> : <Eye />}</IconToggle>
            <IconToggle label={el.locked ? "Unlock" : "Lock"} active={el.locked} onClick={() => update({ locked: !el.locked })}>{el.locked ? <Lock /> : <Unlock />}</IconToggle>
            <IconToggle label="Duplicate (Ctrl+D)" onClick={() => duplicate([el.id])}><Copy /></IconToggle>
            <IconToggle label="Delete (Del)" onClick={() => removeElements([el.id])} disabled={el.locked}><Trash2 /></IconToggle>
          </div>
        }
      >
        <Input value={el.name ?? ""} placeholder={`Untitled ${typeLabel.toLowerCase()}`} onChange={(e) => update({ name: e.target.value }, "name")} className="h-8 rounded-lg text-[13px]" />
        {el.slot && <p className="text-[11px] text-fg-subtle">Template field: <span className="text-fg-muted">{el.slot}</span></p>}
      </Section>

      {el.type === "text" && <TextProperties el={el} kit={kit} />}
      {(el.type === "rect" || el.type === "ellipse") && <ShapeProperties el={el} kit={kit} />}
      {el.type === "image" && <ImageProperties el={el} kit={kit} />}

      <Section title="Layout">
        <div className="grid grid-cols-2 gap-2">
          <NumberInput label="X" value={el.x} onChange={(x) => update({ x }, "x")} />
          <NumberInput label="Y" value={el.y} onChange={(y) => update({ y }, "y")} />
          <NumberInput label="W" value={el.width} min={1} onChange={(width) => update({ width }, "w")} />
          <NumberInput label="H" value={el.height} min={1} onChange={(height) => update({ height }, "h")} />
          <NumberInput label="Rot" value={el.rotation} min={-360} max={360} suffix="°" onChange={(rotation) => update({ rotation }, "rot")} />
        </div>
        <SliderRow label="Opacity" value={Math.round(el.opacity * 100)} min={0} max={100} onChange={(v) => update({ opacity: v / 100 }, "opacity")} format={(v) => `${v}%`} />
        <div className="flex items-center justify-between">
          <span className="text-xs text-fg-muted">Align to page</span>
          <div className="flex">
            <IconToggle label="Left" onClick={() => update({ x: 0 })}><AlignStartVertical /></IconToggle>
            <IconToggle label="Center" onClick={() => update({ x: (doc.width - el.width) / 2 })}><AlignCenterVertical /></IconToggle>
            <IconToggle label="Right" onClick={() => update({ x: doc.width - el.width })}><AlignEndVertical /></IconToggle>
            <IconToggle label="Top" onClick={() => update({ y: 0 })}><AlignStartHorizontal /></IconToggle>
            <IconToggle label="Middle" onClick={() => update({ y: (doc.height - el.height) / 2 })}><AlignCenterHorizontal /></IconToggle>
            <IconToggle label="Bottom" onClick={() => update({ y: doc.height - el.height })}><AlignEndHorizontal /></IconToggle>
          </div>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-fg-muted">Arrange</span>
          <div className="flex">
            <IconToggle label="Bring to front (Ctrl+Shift+])" onClick={() => arrange([el.id], "front")}><BringToFront /></IconToggle>
            <IconToggle label="Bring forward (Ctrl+])" onClick={() => arrange([el.id], "forward")}><ChevronUp /></IconToggle>
            <IconToggle label="Send backward (Ctrl+[)" onClick={() => arrange([el.id], "backward")}><ChevronDown /></IconToggle>
            <IconToggle label="Send to back (Ctrl+Shift+[)" onClick={() => arrange([el.id], "back")}><SendToBack /></IconToggle>
          </div>
        </div>
      </Section>
    </>
  );
}

function TextProperties({ el, kit }: { el: TextElement; kit: BrandKit }) {
  const update = useUpdate(el.id);
  const family = resolveFont(el.fontFamily, kit.fonts);
  const fontOptions = [
    { value: "$heading", label: <span style={{ fontFamily: kit.fonts.heading }}>Brand heading · {kit.fonts.heading}</span> },
    { value: "$body", label: <span style={{ fontFamily: kit.fonts.body }}>Brand body · {kit.fonts.body}</span> },
    ...FONT_FAMILIES.map((f) => ({ value: f, label: <span style={{ fontFamily: f }}>{f}</span> })),
  ];
  const setFamily = (fontFamily: string) => update({ fontFamily, fontWeight: nearestWeight(resolveFont(fontFamily, kit.fonts), el.fontWeight) });
  return (
    <>
      <Section title="Text">
        <Textarea value={el.text} onChange={(e) => update({ text: e.target.value }, "text")} className="min-h-20 rounded-lg text-[13px]" />
        <Select size="sm" value={el.fontFamily} onValueChange={setFamily} options={fontOptions} />
        <div className="flex gap-2">
          <Select size="sm" className="flex-1" value={String(nearestWeight(family, el.fontWeight))} onValueChange={(v) => update({ fontWeight: Number(v) })} options={fontWeights(family).map((w) => ({ value: String(w), label: WEIGHT_NAMES[w] ?? w }))} />
          <NumberInput className="w-20 flex-none" value={el.fontSize} min={4} max={2000} suffix="px" onChange={(fontSize) => update({ fontSize }, "size")} />
        </div>
        <div className="flex items-center justify-between">
          <div className="flex">
            <IconToggle label="Italic" active={el.italic} onClick={() => update({ italic: !el.italic })}><Italic /></IconToggle>
            <IconToggle label="Underline" active={el.underline} onClick={() => update({ underline: !el.underline })}><Underline /></IconToggle>
            <IconToggle label="Uppercase" active={el.uppercase} onClick={() => update({ uppercase: !el.uppercase })}><CaseUpper /></IconToggle>
          </div>
          <SegmentedControl
            size="sm"
            value={el.align}
            onChange={(align) => update({ align })}
            options={[
              { value: "left", label: "", icon: <AlignLeft /> },
              { value: "center", label: "", icon: <AlignCenter /> },
              { value: "right", label: "", icon: <AlignRight /> },
            ]}
          />
        </div>
        <Row label="Vertical">
          <SegmentedControl
            size="sm"
            className="w-full [&>button]:flex-1 [&>button]:justify-center"
            value={el.verticalAlign ?? "middle"}
            onChange={(verticalAlign) => update({ verticalAlign })}
            options={[
              { value: "top", label: "", icon: <ArrowUpToLine /> },
              { value: "middle", label: "", icon: <AlignCenterHorizontal /> },
              { value: "bottom", label: "", icon: <ArrowDownToLine /> },
            ]}
          />
        </Row>
        <Row label="Color">
          <ColorInput value={el.fill} onChange={(fill) => update({ fill }, "fill")} kit={kit} />
        </Row>
        <SliderRow label="Line height" value={el.lineHeight} min={0.7} max={2.5} step={0.01} onChange={(lineHeight) => update({ lineHeight }, "lh")} />
        <SliderRow label="Spacing" value={el.letterSpacing} min={-0.1} max={0.6} step={0.005} onChange={(letterSpacing) => update({ letterSpacing }, "ls")} format={(v) => v.toFixed(2)} />
        <Row label="Shrink to fit">
          <Switch checked={Boolean(el.autoFit)} onCheckedChange={(autoFit) => update({ autoFit })} />
          <span className="text-[11px] text-fg-subtle">Keeps long text inside its box</span>
        </Row>
      </Section>
      <Section title="Outline">
        <Row label="Color">
          <ColorInput value={el.stroke ?? "$dark"} onChange={(stroke) => update({ stroke, strokeWidth: el.strokeWidth || 2 }, "stroke")} kit={kit} />
        </Row>
        <SliderRow label="Width" value={el.strokeWidth ?? 0} min={0} max={Math.max(20, el.fontSize / 6)} step={0.5} onChange={(strokeWidth) => update({ strokeWidth, stroke: el.stroke ?? "$dark" }, "sw")} />
      </Section>
      <ShadowSection shadow={el.shadow} onChange={(shadow, key) => update({ shadow }, key)} kit={kit} />
    </>
  );
}

function ShapeProperties({ el, kit }: { el: ShapeElement; kit: BrandKit }) {
  const update = useUpdate(el.id);
  return (
    <>
      <Section title="Fill">
        <FillInput value={el.fill} onChange={(fill, key) => update({ fill }, key ?? "fill-mode")} kit={kit} />
      </Section>
      <Section title="Border">
        {el.type === "rect" && <SliderRow label="Radius" value={el.radius ?? 0} min={0} max={Math.round(Math.min(el.width, el.height) / 2)} onChange={(radius) => update({ radius }, "radius")} />}
        <Row label="Color">
          <ColorInput value={el.stroke ?? "$dark"} onChange={(stroke) => update({ stroke, strokeWidth: el.strokeWidth || 4 }, "stroke")} kit={kit} />
        </Row>
        <SliderRow label="Width" value={el.strokeWidth ?? 0} min={0} max={60} onChange={(strokeWidth) => update({ strokeWidth, stroke: el.stroke ?? "$dark" }, "sw")} />
      </Section>
      <ShadowSection shadow={el.shadow} onChange={(shadow, key) => update({ shadow }, key)} kit={kit} />
    </>
  );
}

function ImageProperties({ el, kit }: { el: ImageElement; kit: BrandKit }) {
  const update = useUpdate(el.id);
  const [picking, setPicking] = useState(false);
  const isLogo = el.assetId === "$logo";
  return (
    <>
      <Section title="Image">
        <div className="bg-checker relative aspect-video overflow-hidden rounded-lg ring-1 ring-border">
          {el.assetId && !isLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/assets/${el.assetId}`} alt="" className="size-full object-contain" />
          ) : isLogo && kit.logoAssetId ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/assets/${kit.logoAssetId}`} alt="Brand logo" className="size-full object-contain p-3" />
          ) : (
            <div className="grid size-full place-items-center text-xs text-fg-subtle">
              <ImageIcon className="mb-1 size-5" />
              No image yet
            </div>
          )}
          {isLogo && <span className="absolute top-2 left-2 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] text-white">Brand logo</span>}
        </div>
        <Button size="sm" className="w-full" onClick={() => setPicking(true)}>
          <RefreshCcw /> {el.assetId ? "Replace image" : "Choose image"}
        </Button>
        <Row label="Fit">
          <SegmentedControl size="sm" className="w-full [&>button]:flex-1 [&>button]:justify-center" value={el.fit} onChange={(fit) => update({ fit })} options={[{ value: "cover", label: "Fill" }, { value: "contain", label: "Fit" }]} />
        </Row>
        <SliderRow label="Radius" value={el.radius ?? 0} min={0} max={Math.round(Math.min(el.width, el.height) / 2)} onChange={(radius) => update({ radius }, "radius")} />
      </Section>
      <Section title="Border">
        <Row label="Color">
          <ColorInput value={el.stroke ?? "$light"} onChange={(stroke) => update({ stroke, strokeWidth: el.strokeWidth || 6 }, "stroke")} kit={kit} />
        </Row>
        <SliderRow label="Width" value={el.strokeWidth ?? 0} min={0} max={60} onChange={(strokeWidth) => update({ strokeWidth, stroke: el.stroke ?? "$light" }, "sw")} />
      </Section>
      <ShadowSection shadow={el.shadow} onChange={(shadow, key) => update({ shadow }, key)} kit={kit} />
      <AssetPicker open={picking} onOpenChange={setPicking} kinds={["image"]} title="Choose an image" onSelect={([asset]) => asset && update({ assetId: asset.id, src: undefined })} />
    </>
  );
}

function ShadowSection({ shadow, onChange, kit }: { shadow?: Shadow; onChange: (shadow: Shadow | undefined, key?: string) => void; kit: BrandKit }) {
  return (
    <Section title="Shadow" action={<Switch checked={Boolean(shadow)} onCheckedChange={(on) => onChange(on ? { color: "$dark@0.35", blur: 24, x: 0, y: 8 } : undefined)} />}>
      {shadow && (
        <>
          <Row label="Color">
            <ColorInput value={shadow.color} onChange={(color) => onChange({ ...shadow, color }, "shadow-color")} kit={kit} />
          </Row>
          <SliderRow label="Blur" value={shadow.blur} min={0} max={160} onChange={(blur) => onChange({ ...shadow, blur }, "shadow-blur")} />
          <SliderRow label="Offset X" value={shadow.x} min={-80} max={80} onChange={(x) => onChange({ ...shadow, x }, "shadow-x")} />
          <SliderRow label="Offset Y" value={shadow.y} min={-80} max={80} onChange={(y) => onChange({ ...shadow, y }, "shadow-y")} />
        </>
      )}
    </Section>
  );
}

function MultiProperties({ elements }: { elements: DesignElement[] }) {
  const { updateElements, removeElements, duplicate, arrange } = useEditor(useShallow((s) => ({ updateElements: s.updateElements, removeElements: s.removeElements, duplicate: s.duplicate, arrange: s.arrange })));
  const ids = elements.map((e) => e.id);
  const minX = Math.min(...elements.map((e) => e.x));
  const maxX = Math.max(...elements.map((e) => e.x + e.width));
  const minY = Math.min(...elements.map((e) => e.y));
  const maxY = Math.max(...elements.map((e) => e.y + e.height));
  const each = (fn: (e: DesignElement) => ElementPatch) => updateElements(Object.fromEntries(elements.map((e) => [e.id, fn(e)])));

  const distribute = (axis: "x" | "y") => {
    const sorted = [...elements].sort((a, b) => a[axis] - b[axis]);
    const size = axis === "x" ? "width" : "height";
    const total = sorted.reduce((sum, e) => sum + e[size], 0);
    const span = (axis === "x" ? maxX - minX : maxY - minY) - total;
    const gap = span / Math.max(1, sorted.length - 1);
    let cursor = axis === "x" ? minX : minY;
    const patches: Record<string, ElementPatch> = {};
    for (const e of sorted) {
      patches[e.id] = { [axis]: cursor };
      cursor += e[size] + gap;
    }
    updateElements(patches);
  };

  return (
    <>
      <Section title={`${elements.length} elements selected`}>
        <div className="flex gap-2">
          <Button size="sm" className="flex-1" onClick={() => duplicate(ids)}><Copy /> Duplicate</Button>
          <Button size="sm" variant="danger" className="flex-1" onClick={() => removeElements(ids)}><Trash2 /> Delete</Button>
        </div>
      </Section>
      <Section title="Align">
        <div className="flex flex-wrap">
          <IconToggle label="Align left" onClick={() => each(() => ({ x: minX }))}><AlignStartVertical /></IconToggle>
          <IconToggle label="Align centers" onClick={() => each((e) => ({ x: (minX + maxX) / 2 - e.width / 2 }))}><AlignCenterVertical /></IconToggle>
          <IconToggle label="Align right" onClick={() => each((e) => ({ x: maxX - e.width }))}><AlignEndVertical /></IconToggle>
          <IconToggle label="Align top" onClick={() => each(() => ({ y: minY }))}><AlignStartHorizontal /></IconToggle>
          <IconToggle label="Align middles" onClick={() => each((e) => ({ y: (minY + maxY) / 2 - e.height / 2 }))}><AlignCenterHorizontal /></IconToggle>
          <IconToggle label="Align bottom" onClick={() => each((e) => ({ y: maxY - e.height }))}><AlignEndHorizontal /></IconToggle>
        </div>
        <div className="flex gap-2">
          <Button size="xs" variant="outline" className="flex-1" disabled={elements.length < 3} onClick={() => distribute("x")}>Distribute horizontally</Button>
          <Button size="xs" variant="outline" className="flex-1" disabled={elements.length < 3} onClick={() => distribute("y")}>Distribute vertically</Button>
        </div>
      </Section>
      <Section title="Arrange">
        <div className="flex">
          <IconToggle label="Bring to front" onClick={() => arrange(ids, "front")}><BringToFront /></IconToggle>
          <IconToggle label="Bring forward" onClick={() => arrange(ids, "forward")}><ChevronUp /></IconToggle>
          <IconToggle label="Send backward" onClick={() => arrange(ids, "backward")}><ChevronDown /></IconToggle>
          <IconToggle label="Send to back" onClick={() => arrange(ids, "back")}><SendToBack /></IconToggle>
        </div>
      </Section>
    </>
  );
}

/** Scales and centres existing content into a new canvas size. */
export function resizeDocument(doc: DesignDocument, width: number, height: number): DesignDocument {
  const k = Math.min(width / doc.width, height / doc.height);
  const dx = (width - doc.width * k) / 2;
  const dy = (height - doc.height * k) / 2;
  const elements = doc.elements.map((el): DesignElement => {
    const box = { x: el.x * k + dx, y: el.y * k + dy, width: el.width * k, height: el.height * k };
    if (el.type === "text") return { ...el, ...box, fontSize: el.fontSize * k, strokeWidth: el.strokeWidth && el.strokeWidth * k };
    if (el.type === "svg") return { ...el, ...box };
    return { ...el, ...box, radius: el.radius && el.radius * k, strokeWidth: el.strokeWidth && el.strokeWidth * k };
  });
  return { ...doc, width, height, elements };
}

function DocumentProperties({ kit, onPresetChange }: { kit: BrandKit; onPresetChange: (preset: string) => void }) {
  const { doc, commit, setBackground } = useEditor(useShallow((s) => ({ doc: s.doc, commit: s.commit, setBackground: s.setBackground })));
  const template = doc.source ? getTemplate(doc.source.templateId) : undefined;
  const preset = DESIGN_PRESETS.find((p) => p.width === doc.width && p.height === doc.height);
  const [picking, setPicking] = useState<string | null>(null);

  const resize = (presetId: string) => {
    const next = getPreset(presetId);
    if (!next) return;
    commit(doc.source ? rebuildDesign(doc, {}, kit, presetId) : resizeDocument(doc, next.width, next.height));
    onPresetChange(presetId);
    useEditor.getState().setZoom(useEditor.getState().zoom, true);
  };
  const setSlot = (key: string, value: string, kind: string) => {
    if (kind === "color") commit(rebuildDesign(doc, { [key]: value }, kit));
    else commit(fillSlots(doc, { [key]: value }), `slot:${key}`);
  };

  return (
    <>
      <Section title="Canvas">
        <Select
          size="sm"
          value={preset?.id}
          placeholder={`Custom · ${doc.width}×${doc.height}`}
          onValueChange={resize}
          options={DESIGN_PRESETS.map((p) => ({ value: p.id, label: `${p.label} · ${p.width}×${p.height}` }))}
        />
        <p className="text-[11px] leading-relaxed text-fg-subtle">{doc.source ? "Changing size re-lays out the template for the new format." : "Changing size scales your content to fit."}</p>
      </Section>
      <Section title="Background">
        <FillInput value={doc.background} onChange={(fill, key) => setBackground(fill, key ? `bg:${key}` : undefined)} kit={kit} />
      </Section>
      {template && doc.source && (
        <Section
          title="Template content"
          action={
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" className="flex items-center gap-1 text-[11px] text-fg-muted hover:text-fg">
                  <LayoutTemplate className="size-3.5" /> Reset layout
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-60 space-y-3">
                <p className="text-xs text-fg-muted">Re-applies the “{template.name}” layout with the current content. Manual moves and style edits are discarded.</p>
                <PopoverClose asChild>
                  <Button size="sm" variant="primary" className="w-full" onClick={() => commit(rebuildDesign(doc, {}, kit))}>Reset layout</Button>
                </PopoverClose>
              </PopoverContent>
            </Popover>
          }
        >
          {template.slots.map((slot) => {
            const value = doc.source!.slots[slot.key] ?? slot.default;
            if (slot.kind === "image")
              return (
                <Row key={slot.key} label={slot.label}>
                  <Button size="xs" variant="outline" className="flex-1" onClick={() => setPicking(slot.key)}>
                    <ImageIcon /> {value ? "Replace" : "Choose"}
                  </Button>
                </Row>
              );
            if (slot.kind === "color")
              return (
                <Row key={slot.key} label={slot.label}>
                  <ColorInput value={value} kit={kit} onChange={(v) => setSlot(slot.key, v, "color")} />
                </Row>
              );
            return (
              <div key={slot.key} className="space-y-1">
                <span className="text-xs text-fg-muted">{slot.label}</span>
                {slot.multiline ? (
                  <Textarea value={value} maxLength={slot.maxLength} onChange={(e) => setSlot(slot.key, e.target.value, "text")} className="min-h-16 rounded-lg text-[13px]" />
                ) : (
                  <Input value={value} maxLength={slot.maxLength} onChange={(e) => setSlot(slot.key, e.target.value, "text")} className="h-8 rounded-lg text-[13px]" />
                )}
              </div>
            );
          })}
          <AssetPicker open={Boolean(picking)} onOpenChange={(open) => !open && setPicking(null)} kinds={["image"]} onSelect={([asset]) => asset && picking && setSlot(picking, asset.id, "image")} />
        </Section>
      )}
      <Section title="Shortcuts">
        <ul className="space-y-1.5 text-[11px] text-fg-subtle">
          {[
            ["Undo / redo", "Ctrl Z · Ctrl ⇧ Z"],
            ["Duplicate", "Ctrl D"],
            ["Delete", "Del"],
            ["Nudge", "Arrows (⇧ ×10)"],
            ["Zoom", "Ctrl + / − / 0"],
            ["Edit text", "Double-click"],
          ].map(([label, keys]) => (
            <li key={label} className="flex justify-between">
              <span>{label}</span>
              <span className="font-mono text-fg-muted">{keys}</span>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
