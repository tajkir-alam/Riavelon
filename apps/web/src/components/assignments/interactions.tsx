"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, MessageSquarePlus, MoreHorizontal, RotateCcw, Send, Sparkles, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button, Field, Input, Textarea } from "@/components/ui";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { answer, approve, askForChanges, cancelAssignment, comment, retry } from "@/features/assignments/actions";
import type { ActionResult } from "@/lib/result";

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<ActionResult<unknown>>, success?: string, after?: () => void) =>
    start(async () => {
      const result = await fn();
      if (!result.ok) return void toast.error(result.error);
      if (success) toast.success(success);
      after?.();
      router.refresh();
    });
  return { pending, run };
}

export function AnswerBox({ id, options, employeeName }: { id: string; options: string[]; employeeName: string }) {
  const [text, setText] = useState("");
  const { pending, run } = useRun();
  const send = (value: string) => run(() => answer({ id, answer: value }), `${employeeName} is back on it`, () => setText(""));
  return (
    <div className="mt-3 flex flex-col gap-2.5">
      {options.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {options.map((option) => (
            <Button key={option} size="sm" variant="outline" disabled={pending} onClick={() => send(option)}>
              {option}
            </Button>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <Textarea
          rows={2}
          value={text}
          placeholder={options.length ? "Or write your own answer…" : "Your answer…"}
          className="min-h-11"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && text.trim()) send(text);
          }}
        />
        <Button variant="primary" className="self-end" loading={pending} disabled={!text.trim()} onClick={() => send(text)} aria-label="Send answer">
          <Send />
        </Button>
      </div>
    </div>
  );
}

export function CommentBox({ id }: { id: string }) {
  const [text, setText] = useState("");
  const { pending, run } = useRun();
  return (
    <div className="flex gap-2">
      <Input
        value={text}
        placeholder="Leave a note on this assignment…"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && text.trim()) run(() => comment({ id, body: text }), undefined, () => setText(""));
        }}
      />
      <Button loading={pending} disabled={!text.trim()} onClick={() => run(() => comment({ id, body: text }), undefined, () => setText(""))} aria-label="Add note">
        <MessageSquarePlus />
      </Button>
    </div>
  );
}

export function ReviewActions({ id, employeeName, size = "md", nextHref, hotkeys }: { id: string; employeeName: string; size?: "sm" | "md"; nextHref?: string; hotkeys?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [rememberOn, setRememberOn] = useState(false);
  const [rule, setRule] = useState("");
  const { pending, run } = useRun();
  const onDone = nextHref ? () => router.push(nextHref) : undefined;

  useEffect(() => {
    if (!hotkeys) return;
    const onKey = (e: KeyboardEvent) => {
      if (open || pending || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (e.key === "a") run(() => approve({ id }), "Approved", onDone);
      if (e.key === "r") {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button size={size} variant="outline" onClick={() => setOpen(true)} disabled={pending}>
          <RotateCcw />
          Request changes
        </Button>
        <Button size={size} variant="primary" loading={pending} onClick={() => run(() => approve({ id }), "Approved", onDone)}>
          <Check />
          Approve
        </Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader icon={<RotateCcw className="size-5" />} title="Request changes" description={`Be specific, like you would with a junior. ${employeeName} revises and hands in again.`} />
          <div className="flex flex-col gap-4">
            <Field label="What should change?">
              <Textarea autoFocus rows={5} value={note} onChange={(e) => setNote(e.target.value)} placeholder="The second caption is too salesy. Use a photo of the actual shop instead of stock. Move Friday's post to the morning." />
            </Field>
            <div className="rounded-2xl border border-border bg-white/[0.02] p-3.5">
              <label className="flex cursor-pointer items-center justify-between gap-3">
                <span>
                  <span className="flex items-center gap-1.5 text-[13px] font-medium">
                    <Sparkles className="size-3.5 text-primary" />
                    Make it a lasting rule
                  </span>
                  <span className="mt-0.5 block text-[12px] text-fg-muted">Saved to learned preferences so it applies to all future work.</span>
                </span>
                <Switch checked={rememberOn} onCheckedChange={setRememberOn} />
              </label>
              {rememberOn && <Input className="mt-3" value={rule} onChange={(e) => setRule(e.target.value)} placeholder="e.g. Never use stock photos of people" maxLength={300} />}
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={pending}
              disabled={note.trim().length < 5}
              onClick={() =>
                run(() => askForChanges({ id, note, remember: rememberOn && rule.trim() ? rule : undefined }), `${employeeName} is revising`, () => {
                  setOpen(false);
                  setNote("");
                  setRule("");
                  setRememberOn(false);
                  onDone?.();
                })
              }
            >
              <Send />
              Send back
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function RetryButton({ id, label = "Retry" }: { id: string; label?: string }) {
  const { pending, run } = useRun();
  return (
    <Button size="sm" variant="outline" loading={pending} onClick={() => run(() => retry({ id }), "Queued again")}>
      <RotateCcw />
      {label}
    </Button>
  );
}

export function AssignmentMenu({ id, canCancel, canRetry }: { id: string; canCancel: boolean; canRetry: boolean }) {
  const { pending, run } = useRun();
  if (!canCancel && !canRetry) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" aria-label="More actions" disabled={pending}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {canRetry && (
          <DropdownMenuItem onSelect={() => run(() => retry({ id }), "Queued again")}>
            <RotateCcw className="size-4" />
            Restart work
          </DropdownMenuItem>
        )}
        {canCancel && (
          <DropdownMenuItem destructive onSelect={() => run(() => cancelAssignment({ id }), "Assignment cancelled")}>
            <XCircle className="size-4" />
            Cancel assignment
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return Boolean(el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)));
}

export function QueueKeys({ prevHref, nextHref }: { prevHref?: string; nextHref?: string }) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || document.querySelector("[role=dialog]")) return;
      if (e.key === "j" && nextHref) router.push(nextHref);
      if (e.key === "k" && prevHref) router.push(prevHref);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prevHref, nextHref, router]);
  return null;
}
