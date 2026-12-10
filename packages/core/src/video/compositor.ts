import {
  activeClips,
  audioSegments,
  easeInOutCubic,
  kenBurns,
  segmentGain,
  textState,
  visualLayers,
  type AudioSegment,
  type Phase,
  type VisualLayer,
} from "./timeline";
import { projectDuration, type MediaClip, type TextClip, type TextStyle, type VideoProject, type VisualClip } from "./types";

/**
 * Draws a VideoProject onto a canvas. The editor preview and the headless renderer both use it,
 * so what the owner sees is exactly what gets exported.
 */

export type CompositorOptions = {
  assetUrl: (assetId: string) => string;
  /** "render" mutes everything and never plays media; sound is mixed separately by the worker. */
  mode?: "preview" | "render";
  /** Called when media finishes loading, so a paused preview can redraw. */
  onMediaReady?: () => void;
};

export type Compositor = {
  readonly project: VideoProject;
  readonly duration: number;
  setProject(project: VideoProject): void;
  /** Resolves when every referenced media file and font has loaded; lists assets that failed. */
  ready(): Promise<{ failed: string[] }>;
  /** Frame-accurate: seeks every visible video and waits for it before drawing. */
  renderFrame(t: number): Promise<void>;
  /** Draws immediately from whatever frame each video currently shows. */
  draw(t: number): void;
  /** Live playback for the editor: keeps media elements in sync with the clock, then draws. */
  play(t: number): void;
  tick(t: number): void;
  pause(): void;
  destroy(): void;
};

type Loaded<E> = { el: E; assetId: string; ready: Promise<void>; status: "loading" | "ok" | "failed" };

const SEEK_TIMEOUT_MS = 8000;
const LOAD_TIMEOUT_MS = 30000;
const DRIFT_TOLERANCE = 0.25;

export function createCompositor(canvas: HTMLCanvasElement, initial: VideoProject, options: CompositorOptions): Compositor {
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas 2D is not available");
  const mode = options.mode ?? "preview";

  let project = initial;
  let duration = projectDuration(project);
  let segments: AudioSegment[] = [];
  let playing = false;
  const images = new Map<string, Loaded<HTMLImageElement>>();
  const videos = new Map<string, Loaded<HTMLVideoElement>>();
  const sounds = new Map<string, Loaded<HTMLAudioElement>>();
  const fontLoads = new Map<string, Promise<unknown>>();

  const settle = <E>(entry: Loaded<E>, promise: Promise<void>) => {
    entry.ready = Promise.race([promise, new Promise<void>((_, reject) => setTimeout(() => reject(new Error("timeout")), LOAD_TIMEOUT_MS))])
      .then(() => {
        entry.status = "ok";
      })
      .catch(() => {
        entry.status = "failed";
      })
      .finally(() => options.onMediaReady?.());
    return entry;
  };

  const mediaReady = (el: HTMLMediaElement) =>
    new Promise<void>((resolve, reject) => {
      if (el.readyState >= 2) return resolve();
      el.addEventListener("loadeddata", () => resolve(), { once: true });
      el.addEventListener("error", () => reject(new Error("media error")), { once: true });
    });

  const loadImage = (assetId: string) => {
    if (images.has(assetId)) return;
    const el = new Image();
    el.decoding = "async";
    el.src = options.assetUrl(assetId);
    images.set(assetId, settle({ el, assetId, ready: Promise.resolve(), status: "loading" }, el.decode()));
  };

  const loadVideo = (clip: MediaClip) => {
    const existing = videos.get(clip.id);
    if (existing?.assetId === clip.assetId) return;
    if (existing) release(existing.el);
    const el = document.createElement("video");
    el.preload = "auto";
    el.playsInline = true;
    el.muted = mode === "render";
    el.src = options.assetUrl(clip.assetId);
    videos.set(clip.id, settle({ el, assetId: clip.assetId, ready: Promise.resolve(), status: "loading" }, mediaReady(el)));
  };

  const loadSound = (segment: AudioSegment) => {
    const existing = sounds.get(segment.clipId);
    if (existing?.assetId === segment.assetId) return;
    if (existing) release(existing.el);
    const el = document.createElement("audio");
    el.preload = "auto";
    el.src = options.assetUrl(segment.assetId);
    sounds.set(segment.clipId, settle({ el, assetId: segment.assetId, ready: Promise.resolve(), status: "loading" }, mediaReady(el)));
  };

  const loadFonts = () => {
    if (typeof document === "undefined" || !document.fonts) return;
    for (const track of project.tracks) {
      if (track.kind !== "text") continue;
      for (const clip of track.clips) {
        const key = `${clip.style.fontWeight} 48px "${clip.style.fontFamily}"`;
        if (!fontLoads.has(key)) fontLoads.set(key, document.fonts.load(key).catch(() => null));
      }
    }
  };

  const release = (el: HTMLMediaElement) => {
    el.pause();
    el.removeAttribute("src");
    el.load();
  };

  const syncMedia = () => {
    const videoClips = new Set<string>();
    const imageAssets = new Set<string>();
    for (const track of project.tracks) {
      if (track.kind !== "visual") continue;
      for (const clip of track.clips) {
        if (clip.type === "video") {
          videoClips.add(clip.id);
          loadVideo(clip);
        } else if (clip.type === "image") {
          imageAssets.add(clip.assetId);
          loadImage(clip.assetId);
        }
      }
    }
    for (const [id, entry] of videos) if (!videoClips.has(id)) (release(entry.el), videos.delete(id));
    for (const id of images.keys()) if (!imageAssets.has(id)) images.delete(id);

    segments = audioSegments(project).filter((s) => !videoClips.has(s.clipId));
    if (mode === "preview") {
      const soundIds = new Set(segments.map((s) => s.clipId));
      for (const segment of segments) loadSound(segment);
      for (const [id, entry] of sounds) if (!soundIds.has(id)) (release(entry.el), sounds.delete(id));
    }
    loadFonts();
  };

  const seek = (el: HTMLVideoElement, target: number) =>
    new Promise<void>((resolve) => {
      if (!el.seeking && Math.abs(el.currentTime - target) < 0.0005) return resolve();
      const timer = setTimeout(done, SEEK_TIMEOUT_MS);
      function done() {
        clearTimeout(timer);
        el.removeEventListener("seeked", done);
        resolve();
      }
      el.addEventListener("seeked", done);
      el.currentTime = target;
    });

  const sourceTime = (clip: MediaClip, local: number, el: HTMLVideoElement) => {
    const target = clip.trimStart + Math.max(0, local);
    const end = Number.isFinite(el.duration) && el.duration > 0 ? el.duration - 1 / (project.fps || 30) : target;
    return Math.max(0, Math.min(target, end));
  };

  const visibleLayers = (t: number) => {
    const out: VisualLayer[] = [];
    for (const track of project.tracks) if (track.kind === "visual" && !track.hidden) out.push(...visualLayers(track, t));
    return out;
  };

  const draw = (t: number) => {
    const W = canvas.width;
    const H = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = project.background;
    ctx.fillRect(0, 0, W, H);
    for (const track of project.tracks) {
      if (track.kind === "visual" && !track.hidden) for (const layer of visualLayers(track, t)) drawVisual(layer, W, H);
      if (track.kind === "text" && !track.hidden) for (const clip of activeClips(track.clips, t)) drawText(clip, t - clip.start, W, H);
    }
  };

  const drawVisual = (layer: VisualLayer, W: number, H: number) => {
    const { clip } = layer;
    const box = clip.type !== "color" && clip.box ? clip.box : null;
    const rect = box ? { x: box.x * W, y: box.y * H, w: box.width * W, h: box.height * H } : { x: 0, y: 0, w: W, h: H };
    let alpha = 1;
    let dx = 0;
    let scale = 1;
    let reveal: { from: number; to: number } | null = null;

    const apply = (phase: Phase | undefined, role: "enter" | "exit" | "outgoing") => {
      if (!phase) return;
      const e = easeInOutCubic(phase.progress);
      if (role === "outgoing") {
        if (phase.kind === "slide") dx -= e * rect.w;
        if (phase.kind === "zoom") scale *= 1 + 0.12 * e;
        return;
      }
      const sign = role === "enter" ? 1 : -1;
      switch (phase.kind) {
        case "fade":
          alpha *= e;
          break;
        case "slide":
          dx += sign * (1 - e) * rect.w;
          break;
        case "zoom":
          alpha *= e;
          scale *= 1 + (role === "enter" ? 0.22 : 0.14) * (1 - e);
          break;
        case "wipe":
          reveal = role === "enter" ? { from: 0, to: e } : { from: 1 - e, to: 1 };
          break;
      }
    };
    apply(layer.enter, "enter");
    apply(layer.exit, "exit");
    apply(layer.outgoing, "outgoing");
    if (alpha <= 0.001) return;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    const r = reveal as { from: number; to: number } | null;
    if (r) ctx.rect(rect.x + rect.w * r.from, rect.y, rect.w * (r.to - r.from), rect.h);
    else ctx.rect(rect.x, rect.y, rect.w, rect.h);
    ctx.clip();
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + rect.h / 2;
    ctx.translate(cx + dx, cy);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cy);

    if (clip.type === "color") {
      if (clip.color2) {
        const gradient = ctx.createLinearGradient(0, rect.y, 0, rect.y + rect.h);
        gradient.addColorStop(0, clip.color);
        gradient.addColorStop(1, clip.color2);
        ctx.fillStyle = gradient;
      } else {
        ctx.fillStyle = clip.color;
      }
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    } else {
      const source = clip.type === "image" ? images.get(clip.assetId) : videos.get(clip.id);
      const el = source?.status === "ok" ? source.el : null;
      const sw = el instanceof HTMLVideoElement ? el.videoWidth : el?.naturalWidth ?? 0;
      const sh = el instanceof HTMLVideoElement ? el.videoHeight : el?.naturalHeight ?? 0;
      if (!el || !sw || !sh) {
        drawMissing(rect, source?.status === "failed");
      } else {
        const fit = clip.fit === "contain" ? Math.min(rect.w / sw, rect.h / sh) : Math.max(rect.w / sw, rect.h / sh);
        let w = sw * fit;
        let h = sh * fit;
        let x = rect.x + (rect.w - w) / 2;
        let y = rect.y + (rect.h - h) / 2;
        if (clip.kenBurns) {
          const motion = kenBurns(clip.id, layer.local / clip.duration);
          x -= (w * (motion.scale - 1)) / 2 - motion.panX * rect.w;
          y -= (h * (motion.scale - 1)) / 2 - motion.panY * rect.h;
          w *= motion.scale;
          h *= motion.scale;
        }
        ctx.drawImage(el, x, y, w, h);
      }
    }
    ctx.restore();
  };

  const drawMissing = (rect: { x: number; y: number; w: number; h: number }, failed: boolean) => {
    ctx.fillStyle = "#10121b";
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    if (mode !== "preview") return;
    ctx.fillStyle = failed ? "rgba(248,113,113,0.8)" : "rgba(255,255,255,0.35)";
    ctx.font = `500 ${Math.round(Math.min(rect.w, rect.h) * 0.045)}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(failed ? "Media unavailable" : "Loading…", rect.x + rect.w / 2, rect.y + rect.h / 2);
  };

  const drawText = (clip: TextClip, local: number, W: number, H: number) => {
    const { style } = clip;
    const state = textState(clip.animation, clip, local);
    if (state.alpha <= 0.001) return;
    const px = style.fontSize * Math.min(W, H);
    ctx.save();
    ctx.font = fontString(style, px);
    ctx.letterSpacing = `${(style.letterSpacing ?? 0) * px}px`;
    ctx.textBaseline = "middle";
    ctx.textAlign = style.align;
    ctx.globalAlpha = state.alpha;

    const value = style.uppercase ? clip.text.toUpperCase() : clip.text;
    const pad = style.background ? px * 0.32 : 0;
    const boxX = style.x * W + state.offsetX * px;
    const boxW = style.width * W;
    const lines = wrapText(ctx, value, Math.max(px, boxW - pad * 2));
    const lineHeight = px * (style.lineHeight ?? 1.15);
    const blockHeight = lines.length * lineHeight;
    const centerY = style.y * H + state.offsetY * px;
    const anchorX = style.align === "left" ? boxX + pad : style.align === "right" ? boxX + boxW - pad : boxX + boxW / 2;

    if (state.scale !== 1) {
      const pivotX = boxX + boxW / 2;
      ctx.translate(pivotX, centerY);
      ctx.scale(state.scale, state.scale);
      ctx.translate(-pivotX, -centerY);
    }

    let remaining = state.visibleChars;
    lines.forEach((line, i) => {
      if (remaining <= 0) return;
      const shown = remaining >= line.length ? line : line.slice(0, remaining);
      remaining -= line.length + 1;
      const y = centerY - blockHeight / 2 + lineHeight * (i + 0.5);
      if (style.background) {
        const width = ctx.measureText(shown).width;
        const left = style.align === "left" ? anchorX : style.align === "right" ? anchorX - width : anchorX - width / 2;
        const height = px * 1.28;
        ctx.fillStyle = style.background;
        ctx.beginPath();
        ctx.roundRect(left - pad, y - height / 2, width + pad * 2, height, px * 0.22);
        ctx.fill();
      }
      if (style.shadow) {
        ctx.shadowColor = "rgba(0,0,0,0.5)";
        ctx.shadowBlur = px * 0.35;
        ctx.shadowOffsetY = px * 0.06;
      }
      ctx.fillStyle = style.color;
      ctx.fillText(shown, anchorX, y);
      ctx.shadowColor = "transparent";
    });
    ctx.restore();
  };

  const playMedia = (el: HTMLMediaElement, target: number, volume: number) => {
    el.volume = Math.max(0, Math.min(1, volume));
    if (el.paused) {
      el.currentTime = target;
      void el.play().catch(() => {});
    } else if (Math.abs(el.currentTime - target) > DRIFT_TOLERANCE) {
      el.currentTime = target;
    }
  };

  const tick = (t: number) => {
    if (playing) {
      const audible = new Map<string, number>();
      for (const segment of audioSegments(project)) audible.set(segment.clipId, segmentGain(segment, t));
      for (const track of project.tracks) {
        if (track.kind !== "visual") continue;
        for (const clip of track.clips) {
          if (clip.type !== "video") continue;
          const entry = videos.get(clip.id);
          if (entry?.status !== "ok") continue;
          const active = !track.hidden && t >= clip.start && t < clip.start + clip.duration;
          if (active) {
            entry.el.muted = !audible.has(clip.id);
            playMedia(entry.el, sourceTime(clip, t - clip.start, entry.el), audible.get(clip.id) ?? 0);
          } else if (!entry.el.paused) {
            entry.el.pause();
          }
        }
      }
      for (const segment of segments) {
        const entry = sounds.get(segment.clipId);
        if (entry?.status !== "ok") continue;
        const active = t >= segment.start && t < segment.start + segment.duration;
        if (active) playMedia(entry.el, segment.trimStart + (t - segment.start), segmentGain(segment, t));
        else if (!entry.el.paused) entry.el.pause();
      }
    }
    draw(t);
  };

  const pauseAll = () => {
    for (const { el } of videos.values()) el.pause();
    for (const { el } of sounds.values()) el.pause();
  };

  canvas.width = project.width;
  canvas.height = project.height;
  syncMedia();

  return {
    get project() {
      return project;
    },
    get duration() {
      return duration;
    },
    setProject(next) {
      project = next;
      duration = projectDuration(next);
      if (canvas.width !== next.width || canvas.height !== next.height) {
        canvas.width = next.width;
        canvas.height = next.height;
      }
      syncMedia();
    },
    async ready() {
      const entries = [...images.values(), ...videos.values(), ...sounds.values()];
      await Promise.all([...entries.map((e) => e.ready), ...fontLoads.values()]);
      if (typeof document !== "undefined" && document.fonts) await document.fonts.ready;
      return { failed: [...new Set(entries.filter((e) => e.status !== "ok").map((e) => e.assetId))] };
    },
    async renderFrame(t) {
      const seeks: Promise<void>[] = [];
      for (const layer of visibleLayers(t)) {
        if (layer.clip.type !== "video") continue;
        const entry = videos.get(layer.clip.id);
        if (entry?.status === "ok") seeks.push(seek(entry.el, sourceTime(layer.clip, layer.local, entry.el)));
      }
      await Promise.all(seeks);
      draw(t);
    },
    draw,
    play(t) {
      playing = true;
      tick(t);
    },
    tick,
    pause() {
      playing = false;
      pauseAll();
    },
    destroy() {
      playing = false;
      for (const { el } of videos.values()) release(el);
      for (const { el } of sounds.values()) release(el);
      videos.clear();
      sounds.clear();
      images.clear();
    },
  };
}

export function fontString(style: Pick<TextStyle, "fontWeight" | "fontFamily">, px: number) {
  return `${style.fontWeight} ${Math.max(1, Math.round(px * 100) / 100)}px "${style.fontFamily}", Inter, system-ui, sans-serif`;
}

export function wrapText(ctx: Pick<CanvasRenderingContext2D, "measureText">, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    let line = words[0];
    for (const word of words.slice(1)) {
      const candidate = `${line} ${word}`;
      if (ctx.measureText(candidate).width <= maxWidth) line = candidate;
      else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines;
}
