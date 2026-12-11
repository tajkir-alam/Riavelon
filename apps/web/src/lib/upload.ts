"use client";

import type { AssetDTO } from "@/features/assets/dto";

export const ACCEPTED_MEDIA = "image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime,audio/mpeg,audio/mp4,audio/wav,audio/x-wav,audio/ogg";

export type UploadLimits = { image: number; video: number; audio: number };

let limitsRequest: Promise<UploadLimits | null> | undefined;

/** Per-kind size limits from the server (MAX_*_UPLOAD_MB), fetched once per page load. */
export function getUploadLimits() {
  limitsRequest ??= fetch("/api/assets/upload").then((r) => (r.ok ? (r.json() as Promise<UploadLimits>) : null)).catch(() => null);
  return limitsRequest;
}

const mb = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${Number((bytes / 1024 / 1024).toFixed(1))} MB`);
const kindOf = (mime: string) => (mime.startsWith("image/") ? "image" : mime.startsWith("video/") ? "video" : mime.startsWith("audio/") ? "audio" : null);
const LABEL = { image: "Images", video: "Videos", audio: "Audio files" } as const;

/** The reason a file is too big, or null. The server checks again. */
export function oversizeReason(file: File, limits: UploadLimits | null) {
  const kind = kindOf(file.type);
  if (!kind || !limits || file.size <= limits[kind]) return null;
  return `“${file.name}” is ${mb(file.size)}. ${LABEL[kind]} can be up to ${mb(limits[kind])}.`;
}

/** "Images up to 10 MB · videos and audio up to 100 MB" */
export function describeLimits(limits: UploadLimits) {
  const groups = new Map<number, string[]>();
  for (const kind of ["image", "video", "audio"] as const) groups.set(limits[kind], [...(groups.get(limits[kind]) ?? []), kind === "image" ? "images" : kind === "video" ? "videos" : "audio"]);
  const parts = [...groups].map(([bytes, kinds]) => `${kinds.join(" and ")} up to ${mb(bytes)}`);
  const text = parts.length === 1 ? `Images, videos and audio · up to ${mb(limits.image)} each` : parts.join(" · ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

async function probe(file: File): Promise<{ width?: number; height?: number; duration?: number }> {
  const url = URL.createObjectURL(file);
  try {
    if (file.type.startsWith("image/")) {
      const img = new Image();
      img.src = url;
      await img.decode();
      return { width: img.naturalWidth, height: img.naturalHeight };
    }
    if (file.type.startsWith("video/") || file.type.startsWith("audio/")) {
      const el = document.createElement(file.type.startsWith("video/") ? "video" : "audio");
      el.preload = "metadata";
      el.src = url;
      await new Promise<void>((resolve, reject) => {
        el.onloadedmetadata = () => resolve();
        el.onerror = () => reject(new Error("Unreadable media"));
      });
      const video = el as HTMLVideoElement;
      return { duration: Number.isFinite(el.duration) ? el.duration : undefined, width: video.videoWidth || undefined, height: video.videoHeight || undefined };
    }
    return {};
  } catch {
    return {};
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function uploadFile(file: File, onProgress?: (fraction: number) => void): Promise<AssetDTO> {
  const reserve = await fetch("/api/assets/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: file.name, mime: file.type, size: file.size }),
  });
  const reservation = await reserve.json();
  if (!reserve.ok) throw new Error(reservation.error ?? "Upload failed");

  const [dims] = await Promise.all([
    probe(file),
    new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", reservation.url);
      for (const [k, v] of Object.entries(reservation.headers as Record<string, string>)) xhr.setRequestHeader(k, v);
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
      xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(`Storage rejected the upload (${xhr.status})`)));
      xhr.onerror = () => reject(new Error("Network error during upload"));
      xhr.send(file);
    }),
  ]);

  const done = await fetch(`/api/assets/${reservation.id}/complete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ width: dims.width ? Math.round(dims.width) : null, height: dims.height ? Math.round(dims.height) : null, duration: dims.duration ?? null }),
  });
  const asset = await done.json();
  if (!done.ok) throw new Error(asset.error ?? "Upload failed");
  return asset as AssetDTO;
}
