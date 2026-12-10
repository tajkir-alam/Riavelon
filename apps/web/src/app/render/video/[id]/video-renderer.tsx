"use client";

import { useEffect, useRef } from "react";
import { createCompositor, type VideoProject } from "@riavelon/core/video";

export type RiavelonVideoHandle = {
  duration: number;
  fps: number;
  width: number;
  height: number;
  renderFrame: (t: number) => Promise<void>;
  /** Renders the frame at t and returns it as a JPEG data URL. */
  captureFrame: (t: number, quality?: number) => Promise<string>;
};

declare global {
  interface Window {
    riavelonVideo?: RiavelonVideoHandle;
  }
}

/** Headless render target: the worker drives `window.riavelonVideo` frame by frame. */
export function VideoRenderer({ project, token }: { project: VideoProject; token: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const compositor = createCompositor(canvas, project, {
      mode: "render",
      assetUrl: (id) => `/api/assets/${encodeURIComponent(id)}?rt=${encodeURIComponent(token)}`,
    });
    let cancelled = false;

    void (async () => {
      const { failed } = await compositor.ready();
      if (cancelled) return;
      if (failed.length) throw new Error(`Media could not be loaded: ${failed.join(", ")}`);
      await compositor.renderFrame(0);
      window.riavelonVideo = {
        duration: compositor.duration,
        fps: project.fps,
        width: project.width,
        height: project.height,
        renderFrame: (t) => compositor.renderFrame(t),
        captureFrame: async (t, quality = 0.92) => {
          await compositor.renderFrame(t);
          return canvas.toDataURL("image/jpeg", quality);
        },
      };
      document.body.dataset.ready = "true";
    })().catch((error: unknown) => {
      document.body.dataset.error = error instanceof Error ? error.message : String(error);
    });

    return () => {
      cancelled = true;
      compositor.destroy();
      delete window.riavelonVideo;
    };
  }, [project, token]);

  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-black">
      <canvas id="riavelon-render" ref={canvasRef} className="max-h-full max-w-full" />
    </div>
  );
}
