import { format, formatDistanceToNowStrict } from "date-fns";
import { AlertTriangle, CheckCircle2, CircleDot, Flag, HelpCircle, Inbox, MessageSquare, RotateCcw, Send, UserRound } from "lucide-react";
import type { AssignmentEvent } from "@riavelon/core/db/schema";
import { RiavelonOrb } from "@/components/riavelon/orb";
import { cn } from "@/lib/utils";
import { AnswerBox, RetryButton } from "./interactions";
import { STATUS_META } from "./meta";

type Event = AssignmentEvent & { userName: string | null };

export function WorkLog({
  assignmentId,
  events,
  employee,
  waiting,
  blocked,
  working,
  currentStep,
}: {
  assignmentId: string;
  events: Event[];
  employee: { name: string; hue: number };
  waiting: boolean;
  blocked: boolean;
  working: boolean;
  currentStep: string | null;
}) {
  const lastQuestion = [...events].reverse().find((e) => e.kind === "question");
  const answeredAfter = lastQuestion && events.some((e) => e.kind === "answer" && e.createdAt > lastQuestion.createdAt);
  const lastError = [...events].reverse().find((e) => e.kind === "error");

  return (
    <ol className="relative flex flex-col">
      <span className="absolute top-3 bottom-3 left-[15px] w-px bg-gradient-to-b from-border-strong via-border to-transparent" aria-hidden />
      {events.map((event) => (
        <li key={event.id} className="relative flex gap-3 pb-4 last:pb-0">
          <Marker event={event} hue={employee.hue} />
          <div className="min-w-0 flex-1 pt-1">
            <EventBody
              event={event}
              employeeName={employee.name}
              answerable={waiting && event.id === lastQuestion?.id && !answeredAfter}
              retryable={blocked && event.id === lastError?.id}
              assignmentId={assignmentId}
            />
          </div>
        </li>
      ))}
      {working && (
        <li className="relative flex gap-3 pt-1">
          <div className="grid size-8 shrink-0 place-items-center">
            <RiavelonOrb size={26} hue={employee.hue} state="working" />
          </div>
          <div className="flex-1 pt-1.5">
            <p className="text-[13px] font-medium text-[#c9c1ff]">{currentStep ?? "Working…"}</p>
            <p className="mt-0.5 text-[11.5px] text-fg-subtle">{employee.name} is working on this right now</p>
          </div>
        </li>
      )}
    </ol>
  );
}

function Marker({ event, hue }: { event: Event; hue: number }) {
  const base = "relative z-[1] grid size-8 shrink-0 place-items-center rounded-full ring-4 ring-[#07080f] [&_svg]:size-3.5";
  switch (event.kind) {
    case "log":
      return event.actor === "riavelon" ? (
        <div className={cn(base, "bg-transparent ring-0")}>
          <span className="size-2 rounded-full" style={{ background: `hsl(${hue} 90% 70%)`, boxShadow: `0 0 10px hsl(${hue} 90% 70%)` }} />
        </div>
      ) : (
        <div className={cn(base, "bg-white/[0.04] text-fg-subtle")}>
          <CircleDot />
        </div>
      );
    case "question":
      return <div className={cn(base, "bg-warning/15 text-warning")}><HelpCircle /></div>;
    case "answer":
    case "comment":
      return <div className={cn(base, "bg-white/[0.06] text-fg")}><UserRound /></div>;
    case "hand_in":
      return <div className={cn(base, "bg-accent/15 text-accent")}><Inbox /></div>;
    case "approved":
      return <div className={cn(base, "bg-success/15 text-success")}><CheckCircle2 /></div>;
    case "changes_requested":
      return <div className={cn(base, "bg-pink/15 text-pink")}><RotateCcw /></div>;
    case "error":
      return <div className={cn(base, "bg-danger/15 text-danger")}><AlertTriangle /></div>;
    case "created":
      return <div className={cn(base, "bg-aurora text-white")}><Flag /></div>;
    default:
      return <div className={cn(base, "bg-white/[0.04] text-fg-subtle")}><Send /></div>;
  }
}

function When({ date }: { date: Date }) {
  return (
    <time suppressHydrationWarning dateTime={date.toISOString()} title={format(date, "PPpp")} className="text-[11px] text-fg-subtle">
      {formatDistanceToNowStrict(date, { addSuffix: true })}
    </time>
  );
}

function EventBody({ event, employeeName, answerable, retryable, assignmentId }: { event: Event; employeeName: string; answerable: boolean; retryable: boolean; assignmentId: string }) {
  const who = event.actor === "riavelon" ? employeeName : event.actor === "system" ? "Riavelon system" : (event.userName ?? "You");
  switch (event.kind) {
    case "created":
      return (
        <p className="text-[13px] text-fg-muted">
          <span className="font-medium text-fg">{event.actor === "system" ? "Created by a recurring responsibility" : `Assigned by ${who}`}</span> · <When date={event.createdAt} />
        </p>
      );
    case "log":
      return (
        <p className={cn("text-[13px]", event.actor === "riavelon" ? "text-fg" : "text-fg-muted")}>
          {event.body} <When date={event.createdAt} />
        </p>
      );
    case "question":
      return (
        <div className={cn("rounded-2xl border p-3.5", answerable ? "border-warning/35 bg-warning/[0.06]" : "border-border bg-white/[0.02]")}>
          <p className="mb-1 flex items-center gap-2 text-[12px] font-medium text-warning">
            {employeeName} asked <When date={event.createdAt} />
          </p>
          <p className="text-[13.5px] leading-relaxed whitespace-pre-line">{event.body}</p>
          {answerable && <AnswerBox id={assignmentId} employeeName={employeeName} options={((event.data as { options?: string[] } | null)?.options ?? []).slice(0, 5)} />}
        </div>
      );
    case "answer":
    case "comment":
      return (
        <div className="rounded-2xl border border-border bg-white/[0.035] p-3.5">
          <p className="mb-1 flex items-center gap-2 text-[12px] font-medium text-fg-muted">
            {who} {event.kind === "answer" ? "answered" : <><MessageSquare className="size-3" /> noted</>} <When date={event.createdAt} />
          </p>
          <p className="text-[13.5px] leading-relaxed whitespace-pre-line">{event.body}</p>
        </div>
      );
    case "hand_in":
      return (
        <div className="glow-border rounded-2xl bg-accent/[0.05] p-3.5">
          <p className="mb-1 flex items-center gap-2 text-[12px] font-medium text-accent">
            {employeeName} handed in <When date={event.createdAt} />
          </p>
          <p className="text-[13.5px] leading-relaxed whitespace-pre-line">{event.body}</p>
        </div>
      );
    case "approved":
      return (
        <p className="text-[13px]">
          <span className="font-medium text-success">{event.actor === "user" ? `Approved by ${who}` : "Approved automatically"}</span>
          {event.body ? <span className="text-fg-muted"> · {event.body}</span> : null} <When date={event.createdAt} />
        </p>
      );
    case "changes_requested":
      return (
        <div className="rounded-2xl border border-pink/30 bg-pink/[0.05] p-3.5">
          <p className="mb-1 flex items-center gap-2 text-[12px] font-medium text-pink">
            {who} requested changes <When date={event.createdAt} />
          </p>
          <p className="text-[13.5px] leading-relaxed whitespace-pre-line">{event.body}</p>
        </div>
      );
    case "error":
      return (
        <div className="rounded-2xl border border-danger/30 bg-danger/[0.06] p-3.5">
          <p className="mb-1 flex items-center gap-2 text-[12px] font-medium text-danger">
            Blocked <When date={event.createdAt} />
          </p>
          <p className="text-[13.5px] leading-relaxed">{event.body}</p>
          {retryable && (
            <div className="mt-3">
              <RetryButton id={assignmentId} />
            </div>
          )}
        </div>
      );
    case "status":
      return (
        <p className="text-[13px] text-fg-muted">
          {who} marked it <span className="font-medium text-fg">{STATUS_META[event.body as keyof typeof STATUS_META]?.label.toLowerCase() ?? event.body}</span> <When date={event.createdAt} />
        </p>
      );
    default:
      return null;
  }
}
