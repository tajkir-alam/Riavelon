"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useOnChange } from "@/lib/use-on-change";
import { ArrowDown, ArrowLeft, ArrowUp, Film, ImagePlus, Music2, Plus, Sparkles, Type, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { STORYBOARD_STYLES, STYLE_LABELS, VIDEO_ASPECTS, type StoryboardStyle, type VideoAspectId } from "@riavelon/core/video";
import { AssetPicker } from "@/components/assets/asset-picker";
import { AssetThumb } from "@/components/assets/asset-thumb";
import { Button, Field, Input } from "@/components/ui";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import type { AssetDTO } from "@/features/assets/dto";
import { createBlankVideo, createVideoFromStoryboard } from "@/features/videos/actions";
import { cn, formatDuration } from "@/lib/utils";

type DraftScene = { key: string; asset: AssetDTO | null; background: string; headline: string; subtext: string; duration: number };

const STYLE_SAMPLE: Record<StoryboardStyle, string> = {
  bold: "font-extrabold uppercase tracking-tight",
  minimal: "font-medium",
  elegant: "font-serif italic",
  cinematic: "font-semibold uppercase tracking-[0.25em] text-[11px]",
  energetic: "font-black uppercase -skew-x-6",
};

const sceneKey = () => Math.random().toString(36).slice(2, 10);

export function NewVideoDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [step, setStep] = useState<"setup" | "scenes">("setup");
  const [name, setName] = useState("");
  const [aspect, setAspect] = useState<VideoAspectId>("9:16");
  const [style, setStyle] = useState<StoryboardStyle>("bold");
  const [scenes, setScenes] = useState<DraftScene[]>([]);
  const [music, setMusic] = useState<AssetDTO | null>(null);
  const [intro, setIntro] = useState(false);
  const [outro, setOutro] = useState(true);
  const [picker, setPicker] = useState<"media" | "music" | null>(null);
  const [pending, startTransition] = useTransition();

  useOnChange(open, (isOpen) => {
    if (!isOpen) return;
    setStep("setup");
    setName("");
    setScenes([]);
    setMusic(null);
  });

  const total = scenes.reduce((sum, s) => sum + s.duration, 0) + (intro ? 2.2 : 0) + (outro ? 3 : 0);
  const title = name.trim() || "Untitled video";

  const addMedia = (assets: AssetDTO[]) =>
    setScenes((current) => [
      ...current,
      ...assets.map((asset) => ({
        key: sceneKey(),
        asset,
        background: "",
        headline: "",
        subtext: "",
        duration: asset.kind === "video" ? Math.max(2, Math.min(8, Math.round((asset.duration ?? 5) * 2) / 2)) : 3.5,
      })),
    ]);

  const update = (key: string, patch: Partial<DraftScene>) => setScenes((s) => s.map((scene) => (scene.key === key ? { ...scene, ...patch } : scene)));
  const move = (index: number, delta: number) =>
    setScenes((s) => {
      const next = [...s];
      const [item] = next.splice(index, 1);
      next.splice(Math.max(0, Math.min(next.length, index + delta)), 0, item);
      return next;
    });

  const createBlank = () =>
    startTransition(async () => {
      const result = await createBlankVideo({ name: title, aspect });
      if (!result.ok) return void toast.error(result.error);
      onOpenChange(false);
      router.push(`/videos/${result.data.id}`);
    });

  const create = () =>
    startTransition(async () => {
      const result = await createVideoFromStoryboard({
        name: title,
        input: {
          aspect,
          style,
          scenes: scenes.map((s) => ({
            media: s.asset && s.asset.kind !== "audio" ? { assetId: s.asset.id, kind: s.asset.kind } : undefined,
            background: s.asset ? undefined : s.background || undefined,
            headline: s.headline.trim() || undefined,
            subtext: s.subtext.trim() || undefined,
            duration: s.duration,
          })),
          musicAssetId: music?.id,
          intro: intro ? {} : undefined,
          outro: outro ? {} : false,
        },
      });
      if (!result.ok) return void toast.error(result.error);
      toast.success("Storyboard ready — fine-tune it in the editor");
      onOpenChange(false);
      router.push(`/videos/${result.data.id}`);
    });

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent size="xl" className="flex max-h-[92dvh] flex-col">
          <DialogHeader
            icon={<Wand2 className="size-5" />}
            title={step === "setup" ? "New video" : "Storyboard"}
            description={
              step === "setup" ? "Choose a format and a look. The storyboard engine handles timing, motion, captions and your brand." : "Add scenes in order. Headlines are optional — they become animated titles."
            }
          />

          {step === "setup" ? (
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto pr-1">
              <Field label="Name">
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Weekend promo reel" maxLength={120} autoFocus />
              </Field>

              <div>
                <div className="label-mono mb-2.5">Format</div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {VIDEO_ASPECTS.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setAspect(a.id)}
                      className={cn(
                        "flex flex-col items-center gap-3 rounded-2xl border p-4 transition-all",
                        aspect === a.id ? "border-primary/60 bg-primary/10 shadow-[0_0_0_4px_rgb(139_124_255/0.12)]" : "border-border hover:border-border-strong hover:bg-surface-hover",
                      )}
                    >
                      <div className="grid h-16 place-items-center">
                        <div className={cn("rounded-md border-2", aspect === a.id ? "border-primary bg-primary/20" : "border-fg-subtle/60")} style={{ height: a.height >= a.width ? 56 : 56 * (a.height / a.width), width: a.height >= a.width ? 56 * (a.width / a.height) : 56 }} />
                      </div>
                      <div className="text-center">
                        <div className="text-[13px] font-medium">{a.label}</div>
                        <div className="mt-0.5 text-[11px] text-fg-subtle">{a.hint}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="label-mono mb-2.5">Look</div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {STORYBOARD_STYLES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStyle(s)}
                      className={cn(
                        "group overflow-hidden rounded-2xl border text-left transition-all",
                        style === s ? "border-primary/60 shadow-[0_0_0_4px_rgb(139_124_255/0.12)]" : "border-border hover:border-border-strong",
                      )}
                    >
                      <div className={cn("grid h-20 place-items-center px-3 text-center text-[15px] text-white", s === "elegant" ? "bg-gradient-to-br from-[#2a1f3d] to-[#0b0b14]" : s === "minimal" ? "bg-[#14161f]" : s === "cinematic" ? "bg-gradient-to-b from-black via-[#1c2230] to-black" : s === "energetic" ? "bg-gradient-to-br from-pink/70 to-primary/70" : "bg-aurora")}>
                        <span className={STYLE_SAMPLE[s]}>Fresh drop</span>
                      </div>
                      <div className="p-3">
                        <div className="text-[13px] font-medium">{STYLE_LABELS[s].label}</div>
                        <div className="mt-0.5 text-[11px] leading-snug text-fg-subtle">{STYLE_LABELS[s].description}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
              {scenes.length === 0 ? (
                <button
                  type="button"
                  onClick={() => setPicker("media")}
                  className="flex w-full flex-col items-center gap-3 rounded-2xl border border-dashed border-border-strong px-6 py-12 text-center transition-colors hover:border-primary/50 hover:bg-primary/5"
                >
                  <div className="grid size-12 place-items-center rounded-2xl bg-aurora-soft ring-1 ring-white/10">
                    <ImagePlus className="size-5" />
                  </div>
                  <div>
                    <div className="text-[15px] font-semibold">Add photos or clips</div>
                    <div className="mt-1 text-[13px] text-fg-muted">From your library, a fresh upload, or free stock footage.</div>
                  </div>
                </button>
              ) : (
                <ol className="space-y-2.5">
                  {scenes.map((scene, index) => (
                    <li key={scene.key} className="glass flex items-start gap-3 rounded-2xl p-3">
                      <div className="flex flex-col items-center gap-1 pt-1">
                        <span className="font-mono text-[11px] text-fg-subtle">{String(index + 1).padStart(2, "0")}</span>
                        <button type="button" disabled={index === 0} onClick={() => move(index, -1)} className="rounded p-0.5 text-fg-subtle hover:text-fg disabled:opacity-30" aria-label="Move up">
                          <ArrowUp className="size-3.5" />
                        </button>
                        <button type="button" disabled={index === scenes.length - 1} onClick={() => move(index, 1)} className="rounded p-0.5 text-fg-subtle hover:text-fg disabled:opacity-30" aria-label="Move down">
                          <ArrowDown className="size-3.5" />
                        </button>
                      </div>
                      {scene.asset ? (
                        <AssetThumb asset={scene.asset} className="h-24 w-20 shrink-0 rounded-xl" />
                      ) : (
                        <label className="relative grid h-24 w-20 shrink-0 cursor-pointer place-items-center rounded-xl ring-1 ring-white/10" style={{ background: scene.background || "var(--grad-aurora)" }}>
                          <Type className="size-5 text-white/80" />
                          <input type="color" value={scene.background || "#7c5cff"} onChange={(e) => update(scene.key, { background: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Slide colour" />
                        </label>
                      )}
                      <div className="grid min-w-0 flex-1 gap-2">
                        <Input value={scene.headline} onChange={(e) => update(scene.key, { headline: e.target.value })} placeholder={scene.asset ? "Headline (optional)" : "Headline"} maxLength={140} className="h-9" />
                        <Input value={scene.subtext} onChange={(e) => update(scene.key, { subtext: e.target.value })} placeholder="Supporting line (optional)" maxLength={240} className="h-9 text-[13px]" />
                      </div>
                      <div className="flex w-24 shrink-0 flex-col gap-1">
                        <span className="label-mono">Seconds</span>
                        <Input type="number" min={1} max={30} step={0.5} value={scene.duration} onChange={(e) => update(scene.key, { duration: Math.max(1, Math.min(30, Number(e.target.value) || 1)) })} className="h-9 font-mono" />
                      </div>
                      <Button variant="ghost" size="icon-sm" onClick={() => setScenes((s) => s.filter((x) => x.key !== scene.key))} aria-label="Remove scene">
                        <X />
                      </Button>
                    </li>
                  ))}
                </ol>
              )}

              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setPicker("media")}>
                  <Film /> Add media
                </Button>
                <Button size="sm" onClick={() => setScenes((s) => [...s, { key: sceneKey(), asset: null, background: "", headline: "", subtext: "", duration: 3 }])}>
                  <Type /> Add text slide
                </Button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="glass flex items-center gap-3 rounded-2xl p-3 sm:col-span-1">
                  <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
                    <Music2 className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium">Music</div>
                    <div className="truncate text-[11px] text-fg-subtle">{music ? music.name : "None — clip audio is kept"}</div>
                  </div>
                  {music ? (
                    <Button variant="ghost" size="icon-sm" onClick={() => setMusic(null)} aria-label="Remove music">
                      <X />
                    </Button>
                  ) : (
                    <Button variant="ghost" size="icon-sm" onClick={() => setPicker("music")} aria-label="Add music">
                      <Plus />
                    </Button>
                  )}
                </div>
                <label className="glass flex cursor-pointer items-center justify-between gap-3 rounded-2xl p-3">
                  <div>
                    <div className="text-[13px] font-medium">Brand intro</div>
                    <div className="text-[11px] text-fg-subtle">Logo + name, 2s</div>
                  </div>
                  <Switch checked={intro} onCheckedChange={setIntro} />
                </label>
                <label className="glass flex cursor-pointer items-center justify-between gap-3 rounded-2xl p-3">
                  <div>
                    <div className="text-[13px] font-medium">Brand outro</div>
                    <div className="text-[11px] text-fg-subtle">Sign-off card, 3s</div>
                  </div>
                  <Switch checked={outro} onCheckedChange={setOutro} />
                </label>
              </div>
            </div>
          )}

          <DialogFooter className="border-t border-border pt-4">
            {step === "setup" ? (
              <>
                <Button variant="ghost" className="mr-auto" loading={pending} onClick={createBlank}>
                  <span className="sm:hidden">Blank timeline</span>
                  <span className="hidden sm:inline">Start from a blank timeline</span>
                </Button>
                <Button variant="primary" onClick={() => setStep("scenes")}>
                  Next: scenes
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost" onClick={() => setStep("setup")} className="mr-auto">
                  <ArrowLeft /> Back
                </Button>
                <span className="font-mono text-xs text-fg-muted">{scenes.length ? `≈ ${formatDuration(total)}` : ""}</span>
                <Button variant="primary" loading={pending} disabled={!scenes.length} onClick={create}>
                  <Sparkles /> Build storyboard
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AssetPicker open={picker === "media"} onOpenChange={(o) => !o && setPicker(null)} kinds={["image", "video"]} multiple title="Add scenes" onSelect={addMedia} />
      <AssetPicker open={picker === "music"} onOpenChange={(o) => !o && setPicker(null)} kinds={["audio"]} title="Choose music" onSelect={([a]) => setMusic(a ?? null)} />
    </>
  );
}
