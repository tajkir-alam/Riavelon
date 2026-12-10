"use client";

import { useEffect, useRef } from "react";
import type { DesignDocument } from "@riavelon/core/design";
import type { BrandKit } from "@riavelon/core/domain";
import { renderDesignToCanvas } from "@/components/design/engine/render";

declare global {
  interface Window {
    riavelonDesign?: { width: number; height: number; toDataURL: (type?: "image/png" | "image/jpeg", quality?: number) => string };
  }
}

export function DesignRenderer({ document: design, kit, token }: { document: DesignDocument; kit: BrandKit; token: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    const target = window.document.createElement("canvas");
    target.id = "riavelon-render";
    host.replaceChildren(target);
    let disposed = false;
    const body = window.document.body;
    delete body.dataset.ready;
    delete body.dataset.error;
    const pending = renderDesignToCanvas(target, design, kit, { renderToken: token, mode: "export" });
    pending
      .then((canvas) => {
        if (disposed) return;
        const element = canvas.getElement();
        window.riavelonDesign = { width: design.width, height: design.height, toDataURL: (type = "image/png", quality) => element.toDataURL(type, quality) };
        body.dataset.ready = "true";
      })
      .catch((error: unknown) => {
        body.dataset.error = error instanceof Error ? error.message : "Render failed";
      });
    return () => {
      disposed = true;
      void pending.then((canvas) => canvas.dispose()).catch(() => undefined);
      target.remove();
    };
  }, [design, kit, token]);

  return (
    <>
      <style>{"nextjs-portal{display:none!important}"}</style>
      <div ref={ref} className="absolute top-0 left-0 z-[100] bg-black" style={{ width: design.width, height: design.height }} />
    </>
  );
}

export function RenderFailure({ message }: { message: string }) {
  useEffect(() => {
    window.document.body.dataset.error = message;
  }, [message]);
  return <p className="p-6 font-mono text-sm text-danger">{message}</p>;
}
