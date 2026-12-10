import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import ffmpegPath from "ffmpeg-static";

const binary = () => {
  const path = process.env.FFMPEG_PATH || ffmpegPath;
  if (!path) throw new Error("ffmpeg binary not found; set FFMPEG_PATH");
  return path;
};

export type FfmpegProcess = { proc: ChildProcessWithoutNullStreams; done: Promise<void> };

/** Spawns ffmpeg; `done` rejects with the tail of stderr on a non-zero exit. */
export function ffmpeg(args: string[], signal?: AbortSignal): FfmpegProcess {
  const proc = spawn(binary(), ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: ["pipe", "pipe", "pipe"] });
  let stderr = "";
  proc.stderr.on("data", (chunk: Buffer) => {
    stderr = (stderr + chunk.toString()).slice(-4000);
  });
  proc.stdout.resume();
  const onAbort = () => proc.kill("SIGKILL");
  signal?.addEventListener("abort", onAbort, { once: true });
  const done = new Promise<void>((resolve, reject) => {
    proc.on("error", reject);
    proc.on("close", (code) => {
      signal?.removeEventListener("abort", onAbort);
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with ${code}: ${stderr.trim().split("\n").slice(-3).join(" | ")}`));
    });
  });
  return { proc, done };
}

/** True when the file has at least one audio stream (ffmpeg-static ships without ffprobe). */
export function hasAudioStream(file: string): Promise<boolean> {
  return new Promise((resolve) => {
    const proc = spawn(binary(), ["-hide_banner", "-i", file], { stdio: ["ignore", "ignore", "pipe"] });
    let out = "";
    proc.stderr.on("data", (chunk: Buffer) => (out += chunk.toString()));
    proc.on("error", () => resolve(false));
    proc.on("close", () => resolve(/Stream #\d+:\d+.*: Audio:/.test(out)));
  });
}
