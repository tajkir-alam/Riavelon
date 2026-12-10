"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import type { DesignDocument } from "@riavelon/core/design";
import type { BrandKit } from "@riavelon/core/domain";
import { cn } from "@/lib/utils";
import { renderDesignToDataUrl } from "./engine/render";

const cache = new WeakMap<DesignDocument, WeakMap<BrandKit, string>>();

/** Shows a stored render when there is one, otherwise renders the document live once it scrolls into view. */
export function DesignThumb({ doc, kit, src, alt = "", className, maxSize = 520 }: { doc: DesignDocument; kit: BrandKit; src?: string | null; alt?: string; className?: string; maxSize?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [, setRendered] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (src || cache.get(doc)?.get(kit)) return;
    const node = ref.current;
    if (!node) return;
    let cancelled = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        renderDesignToDataUrl(doc, kit, maxSize)
          .then((url) => {
            if (!cache.has(doc)) cache.set(doc, new WeakMap());
            cache.get(doc)!.set(kit, url);
            if (!cancelled) setRendered((n) => n + 1);
          })
          .catch(() => !cancelled && setFailed(true));
      },
      { rootMargin: "200px" },
    );
    observer.observe(node);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [doc, kit, src, maxSize]);

  const url = src ?? cache.get(doc)?.get(kit) ?? null;
  return (
    <div ref={ref} className={cn("bg-checker relative overflow-hidden", className)} style={{ aspectRatio: `${doc.width} / ${doc.height}` }}>
      {url ? <img src={url} alt={alt} className="absolute inset-0 size-full object-contain" draggable={false} /> : <div className={cn("absolute inset-0", failed ? "bg-danger/10" : "shimmer")} />}
    </div>
  );
}
