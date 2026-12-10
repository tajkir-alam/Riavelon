"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, ChevronDown, Copy, FileText } from "lucide-react";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";

export function DocumentCard({ title, markdown, defaultOpen = false }: { title: string; markdown: string; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [copied, setCopied] = useState(false);
  const words = markdown.split(/\s+/).filter(Boolean).length;

  async function copy() {
    await navigator.clipboard.writeText(markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <article className="glass overflow-hidden rounded-2xl">
      <header className="flex items-center gap-3 px-4 py-3">
        <div className="grid size-8 place-items-center rounded-lg bg-aurora-soft text-primary ring-1 ring-white/10">
          <FileText className="size-4" />
        </div>
        <button type="button" onClick={() => setOpen((v) => !v)} className="min-w-0 flex-1 text-left">
          <p className="truncate text-[13.5px] font-semibold">{title}</p>
          <p className="text-[11.5px] text-fg-subtle">{words.toLocaleString()} words · {Math.max(1, Math.round(words / 220))} min read</p>
        </button>
        <Button size="icon-sm" variant="ghost" onClick={copy} aria-label="Copy Markdown">
          {copied ? <Check className="text-success" /> : <Copy />}
        </Button>
        <Button size="icon-sm" variant="ghost" onClick={() => setOpen((v) => !v)} aria-label={open ? "Collapse" : "Expand"}>
          <ChevronDown className={cn("transition-transform", open && "rotate-180")} />
        </Button>
      </header>
      <div className={cn("relative border-t border-border px-5 py-4", !open && "max-h-44 overflow-hidden")}>
        <div className="prose-riavelon">
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ a: (props) => <a {...props} target="_blank" rel="noreferrer noopener" /> }}>
            {markdown}
          </ReactMarkdown>
        </div>
        {!open && (
          <button type="button" onClick={() => setOpen(true)} className="absolute inset-x-0 bottom-0 flex h-20 items-end justify-center bg-gradient-to-t from-[#0b0c14] to-transparent pb-3 text-[12px] font-medium text-accent">
            Read the full document
          </button>
        )}
      </div>
    </article>
  );
}
