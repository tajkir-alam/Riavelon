import { createWriteStream } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { logActivity } from "@riavelon/core/activity";
import { logger } from "@riavelon/core/logger";
import type { JobPayload, JOBS } from "@riavelon/core/queue";
import { signRenderToken } from "@riavelon/core/render-token";
import { getAssets, storeAsset } from "@riavelon/core/repos/assets";
import { getVideo, updateVideo } from "@riavelon/core/repos/videos";
import { storage } from "@riavelon/core/storage";
import { audioSegments, projectDuration, type AudioSegment, type VideoProject } from "@riavelon/core/video";
import { decodeDataUrl, evaluateResilient, RenderError, renderPageUrl, throwIfAborted, withRenderPage } from "../render/browser";
import { ffmpeg, hasAudioStream } from "../render/ffmpeg";

const PROGRESS_INTERVAL_MS = 1500;
const FRAMES_SHARE = 90;

type Job = JobPayload<typeof JOBS.videoRender>;

export async function renderVideoJob({ workspaceId, videoId }: Job, signal: AbortSignal): Promise<void> {
  const video = await getVideo(workspaceId, videoId);
  if (!video) return void logger.warn({ videoId }, "video render skipped: video no longer exists");

  const log = logger.child({ videoId });
  const project = video.project;
  const work = await mkdtemp(join(tmpdir(), "riavelon-video-"));
  const started = Date.now();
  await updateVideo(workspaceId, videoId, { renderStatus: "rendering", renderProgress: 0, renderError: null });

  try {
    const duration = projectDuration(project);
    if (duration < 0.1) throw new RenderError("This video has no clips to render.");

    const progress = throttledProgress(workspaceId, videoId);
    const frames = join(work, "frames.mp4");
    const poster = await renderFrames(project, duration, frames, { workspaceId, videoId, signal, onProgress: (p) => progress(Math.round(p * FRAMES_SHARE)) });

    progress(FRAMES_SHARE + 2, true);
    const output = join(work, "final.mp4");
    const mixed = await muxAudio(workspaceId, project, duration, frames, output, work, signal);
    throwIfAborted(signal);
    progress(97, true);

    const [mp4, posterAsset] = await Promise.all([
      readFile(mixed ? output : frames).then((body) =>
        storeAsset(workspaceId, body, { name: `${video.name}.mp4`, mime: "video/mp4", origin: "render", width: project.width, height: project.height, duration, tags: ["video"] }),
      ),
      storeAsset(workspaceId, poster, { name: `${video.name} — poster.jpg`, mime: "image/jpeg", origin: "render", width: project.width, height: project.height, tags: ["video", "poster"] }),
    ]);

    await updateVideo(workspaceId, videoId, {
      renderStatus: "ready",
      renderProgress: 100,
      renderError: null,
      renderAssetId: mp4.id,
      posterAssetId: posterAsset.id,
      renderedAt: new Date(),
    });
    await logActivity({ workspaceId, actor: "system", verb: "rendered", subjectType: "video", subjectId: videoId, summary: `Rendered “${video.name}” to MP4 (${duration.toFixed(1)}s)` });
    log.info({ seconds: duration, ms: Date.now() - started }, "video rendered");
  } catch (error) {
    const message = error instanceof RenderError ? error.message : "The renderer hit an unexpected problem. Try again in a moment.";
    await updateVideo(workspaceId, videoId, { renderStatus: "failed", renderError: message }).catch(() => {});
    if (error instanceof RenderError) return void log.warn({ reason: error.message }, "video render failed");
    throw error;
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => {});
  }
}

function throttledProgress(workspaceId: string, videoId: string) {
  let last = 0;
  let lastValue = -1;
  return (value: number, force = false) => {
    const now = Date.now();
    if (value === lastValue || (!force && now - last < PROGRESS_INTERVAL_MS)) return;
    last = now;
    lastValue = value;
    void updateVideo(workspaceId, videoId, { renderProgress: Math.min(99, value) }).catch(() => {});
  };
}

/** Steps the render page through every frame and encodes them to a silent H.264 file. Returns a poster JPEG. */
async function renderFrames(
  project: VideoProject,
  duration: number,
  output: string,
  ctx: { workspaceId: string; videoId: string; signal: AbortSignal; onProgress: (fraction: number) => void },
): Promise<Buffer> {
  const fps = project.fps || 30;
  const total = Math.max(1, Math.round(duration * fps));
  const posterFrame = Math.min(total - 1, Math.round(Math.min(duration * 0.3, 1.5) * fps));
  const token = await signRenderToken({ kind: "video", id: ctx.videoId, workspaceId: ctx.workspaceId }, 60 * 60 * 3);
  const viewport = { width: Math.min(project.width, 1920), height: Math.min(project.height, 1920) };

  return withRenderPage(renderPageUrl("video", ctx.videoId, token), { viewport, signal: ctx.signal, readyTimeoutMs: 180_000 }, async (page) => {
    const encoder = ffmpeg(
      ["-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "pipe:0", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-r", String(fps), "-movflags", "+faststart", output],
      ctx.signal,
    );
    const encoderFailed = encoder.done.then(
      () => null,
      (error: Error) => error,
    );
    let poster: Buffer | null = null;
    try {
      for (let i = 0; i < total; i++) {
        throwIfAborted(ctx.signal);
        const dataUrl = await evaluateResilient(page, () => page.evaluate((t) => window.riavelonVideo!.captureFrame(t, 0.92), i / fps));
        const frame = decodeDataUrl(dataUrl);
        if (i === posterFrame) poster = frame;
        if (!encoder.proc.stdin.write(frame)) {
          const failure = await Promise.race([new Promise<null>((r) => encoder.proc.stdin.once("drain", () => r(null))), encoderFailed]);
          if (failure) throw failure;
        }
        ctx.onProgress((i + 1) / total);
      }
      encoder.proc.stdin.end();
      await encoder.done;
    } catch (error) {
      encoder.proc.kill("SIGKILL");
      throw error;
    }
    return poster!;
  });
}

declare global {
  interface Window {
    riavelonVideo?: { captureFrame: (t: number, quality?: number) => Promise<string> };
  }
}

async function download(workspaceId: string, assetIds: string[], dir: string): Promise<Map<string, string>> {
  const assets = await getAssets(workspaceId, assetIds);
  const files = new Map<string, string>();
  await Promise.all(
    assets.map(async (asset) => {
      const file = join(dir, `${asset.id}.${asset.storageKey.split(".").pop() ?? "bin"}`);
      const object = await storage().get(asset.storageKey);
      await pipeline(Readable.fromWeb(object.body as unknown as WebReadableStream<Uint8Array>), createWriteStream(file));
      files.set(asset.id, file);
    }),
  );
  return files;
}

/** Mixes every audible segment under the frames. Returns false when the video has no sound. */
async function muxAudio(workspaceId: string, project: VideoProject, duration: number, frames: string, output: string, dir: string, signal: AbortSignal): Promise<boolean> {
  const segments = audioSegments(project).filter((s) => s.start < duration && s.volume > 0);
  if (!segments.length) return false;

  const files = await download(workspaceId, [...new Set(segments.map((s) => s.assetId))], dir);
  const audible = new Map<string, boolean>();
  await Promise.all([...files].map(async ([id, file]) => audible.set(id, await hasAudioStream(file))));
  const usable = segments.filter((s) => audible.get(s.assetId));
  if (!usable.length) return false;

  const inputs = [...new Set(usable.map((s) => s.assetId))];
  const args = ["-i", frames];
  for (const id of inputs) args.push("-i", files.get(id)!);

  const filters = usable.map((s, i) => `[${inputs.indexOf(s.assetId) + 1}:a]${segmentFilter(s, duration)}[a${i}]`);
  const labels = usable.map((_, i) => `[a${i}]`).join("");
  filters.push(`${labels}amix=inputs=${usable.length}:duration=longest:dropout_transition=0:normalize=0,alimiter=limit=0.95,apad[mix]`);

  args.push(
    "-filter_complex", filters.join(";"),
    "-map", "0:v", "-map", "[mix]",
    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
    "-t", duration.toFixed(3),
    "-movflags", "+faststart",
    output,
  );
  await ffmpeg(args, signal).done;
  return true;
}

function segmentFilter(s: AudioSegment, total: number) {
  const length = Math.max(0.05, Math.min(s.duration, total - s.start));
  const delay = Math.round(s.start * 1000);
  const parts = [
    `atrim=start=${s.trimStart.toFixed(3)}:duration=${length.toFixed(3)}`,
    "asetpts=PTS-STARTPTS",
    "aresample=48000",
    "aformat=channel_layouts=stereo",
    `volume=${s.volume.toFixed(3)}`,
  ];
  if (s.fadeIn > 0) parts.push(`afade=t=in:st=0:d=${Math.min(s.fadeIn, length).toFixed(3)}`);
  if (s.fadeOut > 0) parts.push(`afade=t=out:st=${Math.max(0, length - s.fadeOut).toFixed(3)}:d=${Math.min(s.fadeOut, length).toFixed(3)}`);
  if (delay > 0) parts.push(`adelay=delays=${delay}:all=1`);
  return parts.join(",");
}
