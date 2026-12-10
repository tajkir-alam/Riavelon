"use client";

import { useMemo, useRef, useState } from "react";
import { AlignCenter, AlignLeft, AlignRight, Copy, Film, Image as ImageIcon, Music2, Palette, Replace, Scissors, Trash2, Type, Wand2 } from "lucide-react";
import { FONT_FAMILIES } from "@riavelon/core/design";
import {
  STYLE_LABELS,
  TEXT_ANIMATIONS,
  TRANSITIONS,
  VIDEO_ASPECTS,
  aspectOf,
  findClip,
  moveClip,
  projectDuration,
  trimClip,
  updateClip,
  type AudioClip,
  type Clip,
  type ColorClip,
  type MediaClip,
  type TextClip,
  type TextStyle,
  type VideoProject,
} from "@riavelon/core/video";
import { AssetPicker } from "@/components/assets/asset-picker";
import { AssetThumb } from "@/components/assets/asset-thumb";
import { Badge, Button, SegmentedControl, Textarea } from "@/components/ui";
import { Select } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tooltip } from "@/components/ui/tooltip";
import { cn, formatDuration } from "@/lib/utils";
import { useEditor, useEditorStore } from "./store";

const TRANSITION_LABELS: Record<(typeof TRANSITIONS)[number], string> = { none: "Cut", fade: "Fade", slide: "Slide", zoom: "Zoom", wipe: "Wipe" };
const ANIMATION_LABELS: Record<(typeof TEXT_ANIMATIONS)[number], string> = { none: "None", fade: "Fade", rise: "Rise", pop: "Pop", slide: "Slide in", typewriter: "Typewriter" };
const WEIGHTS = [300, 400, 500, 600, 700, 800, 900];

export function Inspector({ palette, onSplit, onDuplicate, onDelete }: { palette: string[]; onSplit: () => void; onDuplicate: () => void; onDelete: () => void }) {
  const project = useEditor((s) => s.project);
  const selectedId = useEditor((s) => s.selectedId);
  const clip = useMemo(() => (selectedId ? findClip(project, selectedId)?.clip ?? null : null), [project, selectedId]);

  if (!clip) return <ProjectPanel palette={palette} />;

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2 px-4 pt-4 pb-2">
        <ClipBadge clip={clip} />
        <div className="ml-auto flex gap-0.5">
          <Tooltip content="Split at playhead (S)">
            <Button variant="ghost" size="icon-sm" onClick={onSplit} aria-label="Split">
              <Scissors />
            </Button>
          </Tooltip>
          <Tooltip content="Duplicate (⌘D)">
            <Button variant="ghost" size="icon-sm" onClick={onDuplicate} aria-label="Duplicate">
              <Copy />
            </Button>
          </Tooltip>
          <Tooltip content="Delete (Del)">
            <Button variant="ghost" size="icon-sm" onClick={onDelete} aria-label="Delete" className="hover:text-danger">
              <Trash2 />
            </Button>
          </Tooltip>
        </div>
      </div>
      <TimingSection clip={clip} />
      {(clip.type === "image" || clip.type === "video") && <MediaSection clip={clip} />}
      {clip.type === "color" && <ColorSection clip={clip} palette={palette} />}
      {clip.type === "text" && <TextSection clip={clip} palette={palette} />}
      {clip.type === "audio" && <AudioSection clip={clip} />}
    </div>
  );
}

function ClipBadge({ clip }: { clip: Clip }) {
  const meta = {
    video: { icon: <Film />, label: "Video clip", tone: "primary" },
    image: { icon: <ImageIcon />, label: "Image", tone: "primary" },
    color: { icon: <Palette />, label: "Colour", tone: "neutral" },
    text: { icon: <Type />, label: "Text", tone: "pink" },
    audio: { icon: <Music2 />, label: "Audio", tone: "accent" },
  } as const;
  const { icon, label, tone } = meta[clip.type];
  return (
    <Badge tone={tone} className="text-xs">
      {icon} {label}
    </Badge>
  );
}

/** Live edits preview immediately and land in history as one step when the gesture ends. */
function useClipEdit(clipId: string) {
  const store = useEditorStore();
  const base = useRef<VideoProject | null>(null);
  const live = <C extends Clip>(patch: Partial<C>) => {
    const s = store.getState();
    base.current ??= s.project;
    s.preview(updateClip<C>(s.project, clipId, patch));
  };
  const settle = () => {
    const s = store.getState();
    if (base.current && base.current !== s.project) s.commit(s.project, base.current);
    base.current = null;
  };
  const set = <C extends Clip>(patch: Partial<C>) => {
    settle();
    const s = store.getState();
    s.commit(updateClip<C>(s.project, clipId, patch));
  };
  return { live, settle, set };
}

function Section({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("border-t border-border px-4 py-4", className)}>
      <h4 className="label-mono mb-3">{title}</h4>
      <div className="space-y-3.5">{children}</div>
    </section>
  );
}

function Row({ label, value, children }: { label: string; value?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-fg-muted">{label}</span>
        {value !== undefined && <span className="font-mono text-[11px] text-fg-subtle tabular-nums">{value}</span>}
      </div>
      {children}
    </div>
  );
}

function SliderRow({ label, value, min, max, step, format, onLive, onDone }: { label: string; value: number; min: number; max: number; step: number; format?: (v: number) => string; onLive: (v: number) => void; onDone: () => void }) {
  return (
    <Row label={label} value={format ? format(value) : value}>
      <Slider value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onLive(v)} onValueCommit={onDone} />
    </Row>
  );
}

function SecondsInput({ value, min = 0, onCommit }: { value: number; min?: number; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const parsed = Number(draft);
    setDraft(null);
    if (Number.isFinite(parsed) && parsed >= min) onCommit(Math.round(parsed * 100) / 100);
  };
  return (
    <div className="relative">
      <input
        value={draft ?? value.toFixed(2)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur();
        }}
        inputMode="decimal"
        className="h-8 w-full rounded-lg border border-border-strong bg-white/[0.03] pr-6 pl-2.5 font-mono text-xs text-fg outline-none focus:border-primary/60"
      />
      <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[10px] text-fg-subtle">s</span>
    </div>
  );
}

export function ColorField({ value, onChange, palette, allowNone }: { value: string | undefined; onChange: (v: string | undefined) => void; palette: string[]; allowNone?: boolean }) {
  const isHex = value ? /^#[0-9a-f]{6}$/i.test(value) : false;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <label className="relative size-7 cursor-pointer overflow-hidden rounded-lg ring-1 ring-white/15 bg-checker">
        <span className="absolute inset-0" style={{ background: value }} />
        <input type="color" value={isHex ? value : "#ffffff"} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Pick colour" />
      </label>
      {palette.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          className={cn("size-5 rounded-md ring-1 ring-white/15 transition-transform hover:scale-110", value?.toLowerCase() === c.toLowerCase() && "ring-2 ring-white")}
          style={{ background: c }}
          aria-label={`Use ${c}`}
        />
      ))}
      {allowNone && (
        <button type="button" onClick={() => onChange(undefined)} className={cn("rounded-md px-1.5 py-0.5 text-[10px] text-fg-subtle ring-1 ring-white/10 hover:text-fg", !value && "text-fg ring-white/40")}>
          None
        </button>
      )}
      <input
        key={value}
        defaultValue={value ?? ""}
        onBlur={(e) => {
          const v = e.target.value.trim();
          if (v && v !== value) onChange(v);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur();
        }}
        placeholder="#hex"
        className="h-7 w-[86px] rounded-lg border border-border-strong bg-white/[0.03] px-2 font-mono text-[11px] text-fg outline-none focus:border-primary/60"
      />
    </div>
  );
}

function TimingSection({ clip }: { clip: Clip }) {
  const store = useEditorStore();
  const asset = useEditor((s) => ("assetId" in clip ? s.assets[clip.assetId] : undefined));
  return (
    <Section title="Timing">
      <div className="grid grid-cols-2 gap-2.5">
        <Row label="Start">
          <SecondsInput value={clip.start} onCommit={(v) => store.getState().commit(moveClip(store.getState().project, clip.id, v))} />
        </Row>
        <Row label="Duration">
          <SecondsInput
            value={clip.duration}
            min={0.2}
            onCommit={(v) => store.getState().commit(trimClip(store.getState().project, clip.id, "end", clip.start + v, asset?.kind === "image" ? null : asset?.duration))}
          />
        </Row>
      </div>
    </Section>
  );
}

function TransitionRows({ clip }: { clip: MediaClip | ColorClip }) {
  const { set } = useClipEdit(clip.id);
  const options = TRANSITIONS.map((t) => ({ value: t, label: TRANSITION_LABELS[t] }));
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <Row label="In">
        <Select size="sm" value={clip.transitionIn} options={options} onValueChange={(v) => set<MediaClip>({ transitionIn: v as MediaClip["transitionIn"] })} />
      </Row>
      <Row label="Out">
        <Select size="sm" value={clip.transitionOut} options={options} onValueChange={(v) => set<MediaClip>({ transitionOut: v as MediaClip["transitionOut"] })} />
      </Row>
    </div>
  );
}

function MediaSection({ clip }: { clip: MediaClip }) {
  const store = useEditorStore();
  const asset = useEditor((s) => s.assets[clip.assetId]);
  const project = useEditor((s) => s.project);
  const { live, settle, set } = useClipEdit(clip.id);
  const [replacing, setReplacing] = useState(false);
  const pixelSquare = project.width / project.height;

  return (
    <>
      <Section title="Media">
        <div className="flex items-center gap-3">
          {asset ? <AssetThumb asset={asset} className="h-14 w-14 shrink-0 rounded-lg" /> : <div className="h-14 w-14 shrink-0 rounded-lg bg-white/5" />}
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-medium">{asset?.name ?? "Missing media"}</div>
            <div className="text-[11px] text-fg-subtle">
              {asset?.width && asset.height ? `${asset.width}×${asset.height}` : ""}
              {asset?.duration ? ` · ${formatDuration(asset.duration)}` : ""}
              {clip.type === "video" && clip.trimStart > 0 ? ` · from ${clip.trimStart.toFixed(1)}s` : ""}
            </div>
          </div>
          <Button size="xs" onClick={() => setReplacing(true)}>
            <Replace /> Replace
          </Button>
        </div>
        <Row label="Fit">
          <SegmentedControl size="sm" value={clip.fit} onChange={(fit) => set<MediaClip>({ fit })} options={[{ value: "cover", label: "Fill frame" }, { value: "contain", label: "Fit inside" }]} />
        </Row>
        <label className="flex items-center justify-between text-xs text-fg-muted">
          Slow zoom (Ken Burns)
          <Switch checked={clip.kenBurns} onCheckedChange={(kenBurns) => set<MediaClip>({ kenBurns })} />
        </label>
        {clip.type === "video" && (
          <SliderRow label="Clip volume" value={clip.volume} min={0} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onLive={(volume) => live<MediaClip>({ volume })} onDone={settle} />
        )}
      </Section>
      <Section title="Placement">
        <SegmentedControl
          size="sm"
          value={clip.box ? "overlay" : "full"}
          onChange={(mode) => set<MediaClip>({ box: mode === "full" ? undefined : { x: 0.56, y: 0.05, width: 0.38, height: round(0.38 * pixelSquare) } })}
          options={[{ value: "full", label: "Full frame" }, { value: "overlay", label: "Overlay" }]}
        />
        {clip.box && (
          <>
            <SliderRow label="Left" value={clip.box.x} min={-0.5} max={1} step={0.005} format={pct} onLive={(x) => live<MediaClip>({ box: { ...clip.box!, x } })} onDone={settle} />
            <SliderRow label="Top" value={clip.box.y} min={-0.5} max={1} step={0.005} format={pct} onLive={(y) => live<MediaClip>({ box: { ...clip.box!, y } })} onDone={settle} />
            <SliderRow
              label="Size"
              value={clip.box.width}
              min={0.05}
              max={1.5}
              step={0.005}
              format={pct}
              onLive={(width) => live<MediaClip>({ box: { ...clip.box!, width, height: round(width * (clip.box!.height / clip.box!.width)) } })}
              onDone={settle}
            />
          </>
        )}
      </Section>
      <Section title="Transitions">
        <TransitionRows clip={clip} />
      </Section>
      <AssetPicker
        open={replacing}
        onOpenChange={setReplacing}
        kinds={[clip.type]}
        title={`Replace ${clip.type}`}
        onSelect={([a]) => {
          if (!a) return;
          store.getState().addAssets([a]);
          set<MediaClip>({ assetId: a.id, trimStart: 0 });
        }}
      />
    </>
  );
}

function ColorSection({ clip, palette }: { clip: ColorClip; palette: string[] }) {
  const { set } = useClipEdit(clip.id);
  return (
    <>
      <Section title="Fill">
        <Row label={clip.color2 ? "Top colour" : "Colour"}>
          <ColorField value={clip.color} palette={palette} onChange={(color) => color && set<ColorClip>({ color })} />
        </Row>
        <label className="flex items-center justify-between text-xs text-fg-muted">
          Gradient
          <Switch checked={Boolean(clip.color2)} onCheckedChange={(on) => set<ColorClip>({ color2: on ? palette[1] ?? "#000000" : undefined })} />
        </label>
        {clip.color2 && (
          <Row label="Bottom colour">
            <ColorField value={clip.color2} palette={palette} onChange={(color2) => color2 && set<ColorClip>({ color2 })} />
          </Row>
        )}
      </Section>
      <Section title="Transitions">
        <TransitionRows clip={clip} />
      </Section>
    </>
  );
}

function TextSection({ clip, palette }: { clip: TextClip; palette: string[] }) {
  const { live, settle, set } = useClipEdit(clip.id);
  const style = clip.style;
  const liveStyle = (patch: Partial<TextStyle>) => live<TextClip>({ style: { ...style, ...patch } });
  const setStyle = (patch: Partial<TextStyle>) => set<TextClip>({ style: { ...style, ...patch } });
  const fonts = useMemo(() => [...new Set([style.fontFamily, ...FONT_FAMILIES])].map((f) => ({ value: f, label: <span style={{ fontFamily: `"${f}"` }}>{f}</span> })), [style.fontFamily]);

  return (
    <>
      <Section title="Text">
        <Textarea
          value={clip.text}
          onChange={(e) => live<TextClip>({ text: e.target.value.slice(0, 500) })}
          onBlur={settle}
          onKeyDown={(e) => e.stopPropagation()}
          rows={3}
          className="min-h-20 text-[13px]"
        />
        <Row label="Animation">
          <Select size="sm" value={clip.animation} options={TEXT_ANIMATIONS.map((a) => ({ value: a, label: ANIMATION_LABELS[a] }))} onValueChange={(v) => set<TextClip>({ animation: v as TextClip["animation"] })} />
        </Row>
      </Section>
      <Section title="Typography">
        <div className="grid grid-cols-[1fr_88px] gap-2">
          <Select size="sm" value={style.fontFamily} options={fonts} onValueChange={(fontFamily) => setStyle({ fontFamily })} />
          <Select size="sm" value={String(style.fontWeight)} options={WEIGHTS.map((w) => ({ value: String(w), label: String(w) }))} onValueChange={(w) => setStyle({ fontWeight: Number(w) })} />
        </div>
        <SliderRow label="Size" value={style.fontSize} min={0.02} max={0.2} step={0.002} format={(v) => `${Math.round(v * 1000) / 10}`} onLive={(fontSize) => liveStyle({ fontSize })} onDone={settle} />
        <div className="flex items-center justify-between gap-2">
          <SegmentedControl
            size="sm"
            value={style.align}
            onChange={(align) => setStyle({ align })}
            options={[
              { value: "left", label: "", icon: <AlignLeft /> },
              { value: "center", label: "", icon: <AlignCenter /> },
              { value: "right", label: "", icon: <AlignRight /> },
            ]}
          />
          <div className="flex items-center gap-3 text-xs text-fg-muted">
            <label className="flex items-center gap-1.5">
              Aa
              <Switch checked={Boolean(style.uppercase)} onCheckedChange={(uppercase) => setStyle({ uppercase })} aria-label="Uppercase" />
            </label>
            <label className="flex items-center gap-1.5">
              Shadow
              <Switch checked={Boolean(style.shadow)} onCheckedChange={(shadow) => setStyle({ shadow })} />
            </label>
          </div>
        </div>
        <SliderRow label="Letter spacing" value={style.letterSpacing ?? 0} min={-0.08} max={0.4} step={0.005} format={(v) => v.toFixed(2)} onLive={(letterSpacing) => liveStyle({ letterSpacing })} onDone={settle} />
        <SliderRow label="Line height" value={style.lineHeight ?? 1.15} min={0.8} max={2} step={0.01} format={(v) => v.toFixed(2)} onLive={(lineHeight) => liveStyle({ lineHeight })} onDone={settle} />
      </Section>
      <Section title="Colour">
        <Row label="Text">
          <ColorField value={style.color} palette={palette} onChange={(color) => color && setStyle({ color })} />
        </Row>
        <Row label="Highlight">
          <ColorField value={style.background} palette={palette} allowNone onChange={(background) => setStyle({ background })} />
        </Row>
      </Section>
      <Section title="Position">
        <SliderRow label="Left" value={style.x} min={-0.2} max={1} step={0.005} format={pct} onLive={(x) => liveStyle({ x })} onDone={settle} />
        <SliderRow label="Vertical" value={style.y} min={0} max={1} step={0.005} format={pct} onLive={(y) => liveStyle({ y })} onDone={settle} />
        <SliderRow label="Box width" value={style.width} min={0.1} max={1.2} step={0.005} format={pct} onLive={(width) => liveStyle({ width })} onDone={settle} />
      </Section>
    </>
  );
}

function AudioSection({ clip }: { clip: AudioClip }) {
  const asset = useEditor((s) => s.assets[clip.assetId]);
  const { live, settle } = useClipEdit(clip.id);
  const maxFade = Math.min(10, clip.duration / 2);
  return (
    <Section title="Sound">
      <div className="flex items-center gap-3">
        <div className="grid size-10 place-items-center rounded-lg bg-accent/10 text-accent">
          <Music2 className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-medium">{asset?.name ?? "Audio"}</div>
          <div className="text-[11px] text-fg-subtle">{clip.trimStart > 0 ? `Starts ${clip.trimStart.toFixed(1)}s into the track` : "From the beginning"}</div>
        </div>
      </div>
      <SliderRow label="Volume" value={clip.volume} min={0} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onLive={(volume) => live<AudioClip>({ volume })} onDone={settle} />
      <SliderRow label="Fade in" value={Math.min(clip.fadeIn, maxFade)} min={0} max={maxFade} step={0.1} format={(v) => `${v.toFixed(1)}s`} onLive={(fadeIn) => live<AudioClip>({ fadeIn })} onDone={settle} />
      <SliderRow label="Fade out" value={Math.min(clip.fadeOut, maxFade)} min={0} max={maxFade} step={0.1} format={(v) => `${v.toFixed(1)}s`} onLive={(fadeOut) => live<AudioClip>({ fadeOut })} onDone={settle} />
    </Section>
  );
}

function ProjectPanel({ palette }: { palette: string[] }) {
  const store = useEditorStore();
  const project = useEditor((s) => s.project);
  const aspect = aspectOf(project);
  const clips = project.tracks.reduce((n, t) => n + t.clips.length, 0);
  const change = (patch: Partial<VideoProject>) => store.getState().commit({ ...store.getState().project, ...patch });

  return (
    <div>
      <div className="px-4 pt-4 pb-3">
        <div className="text-[13px] font-semibold">Project</div>
        <p className="mt-1 text-xs text-fg-muted">Select a clip on the timeline or the preview to edit it.</p>
      </div>
      <Section title="Format">
        <div className="grid grid-cols-2 gap-2">
          {VIDEO_ASPECTS.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => change({ width: a.width, height: a.height })}
              className={cn("rounded-xl border px-2.5 py-2 text-left transition-colors", a.id === aspect.id ? "border-primary/60 bg-primary/10" : "border-border hover:bg-surface-hover")}
            >
              <div className="font-mono text-xs">{a.id}</div>
              <div className="truncate text-[10px] text-fg-subtle">{a.hint}</div>
            </button>
          ))}
        </div>
        <Row label="Background">
          <ColorField value={project.background} palette={palette} onChange={(background) => background && change({ background })} />
        </Row>
      </Section>
      <Section title="Summary">
        <dl className="grid grid-cols-2 gap-y-2 text-xs">
          <dt className="text-fg-muted">Length</dt>
          <dd className="text-right font-mono">{formatDuration(projectDuration(project))}</dd>
          <dt className="text-fg-muted">Resolution</dt>
          <dd className="text-right font-mono">
            {project.width}×{project.height}
          </dd>
          <dt className="text-fg-muted">Frame rate</dt>
          <dd className="text-right font-mono">{project.fps} fps</dd>
          <dt className="text-fg-muted">Clips</dt>
          <dd className="text-right font-mono">{clips}</dd>
        </dl>
      </Section>
      {project.source && (
        <Section title="Storyboard">
          <div className="flex items-start gap-2.5 rounded-xl bg-aurora-soft p-3 ring-1 ring-white/10">
            <Wand2 className="mt-0.5 size-4 shrink-0 text-primary" />
            <p className="text-xs leading-relaxed text-fg-muted">
              Built from a {project.source.scenes.length}-scene storyboard in the <span className="text-fg">{STYLE_LABELS[project.source.style].label}</span> style. Your edits here are kept as-is.
            </p>
          </div>
        </Section>
      )}
    </div>
  );
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const round = (n: number) => Math.round(n * 1000) / 1000;
