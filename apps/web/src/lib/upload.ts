"use client";

import type { AssetDTO } from "@/features/assets/dto";

export const ACCEPTED_MEDIA = "image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime,audio/mpeg,audio/mp4,audio/wav,audio/x-wav,audio/ogg";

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
