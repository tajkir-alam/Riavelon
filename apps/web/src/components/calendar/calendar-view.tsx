"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useOnChange } from "@/lib/use-on-change";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { DndContext, DragOverlay, PointerSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import { CalendarDays, ChevronLeft, ChevronRight, GripVertical, Inbox, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { PLATFORMS } from "@riavelon/core/domain";
import { PlatformGlyph, PlatformStack } from "@/components/posts/platform";
import { POST_STATUS, PostStatusBadge } from "@/components/posts/status";
import { useShell } from "@/components/shell/shell-context";
import { Button, EmptyState, SegmentedControl } from "@/components/ui";
import { reschedulePost } from "@/features/posts/actions";
import type { PostDTO } from "@/features/posts/dto";
import { cn } from "@/lib/utils";
import { addDays, addMonths, atLocal, calendarRange, dayLabel, localTime, monthOf, titleFor, todayKey, type CalendarView as View } from "./calendar-utils";

type ColorBy = "status" | "platform";
type Props = { initialPosts: PostDTO[]; unscheduled: PostDTO[]; initialView: View; initialDate: string };

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const LOCKED = new Set<PostDTO["status"]>(["published", "publishing"]);

const whenOf = (p: PostDTO) => p.publishedAt ?? p.scheduledAt;
const colorOf = (p: PostDTO, by: ColorBy) => (by === "platform" && p.platforms[0] ? PLATFORMS[p.platforms[0]].color : POST_STATUS[p.status].color);

export function CalendarView({ initialPosts, unscheduled: initialUnscheduled, initialView, initialDate }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const { employee } = useShell();
  const tz = employee.timezone;
  const [view, setView] = useState<View>(initialView);
  const [cursor, setCursor] = useState(initialDate);
  const [posts, setPosts] = useState(initialPosts);
  const [unscheduled, setUnscheduled] = useState(initialUnscheduled);
  const [colorBy, setColorBy] = useState<ColorBy>("status");
  const [selected, setSelected] = useState<string>(initialDate);
  const [dragging, setDragging] = useState<PostDTO | null>(null);
  const [loading, startLoading] = useTransition();
  const today = todayKey(tz);

  const range = useMemo(() => calendarRange(view, cursor, tz), [view, cursor, tz]);

  useOnChange(initialPosts, setPosts);
  useOnChange(initialUnscheduled, setUnscheduled);

  const navigate = (nextView: View, nextCursor: string) => {
    setView(nextView);
    setCursor(nextCursor);
    startLoading(() => router.replace(`${pathname}?view=${nextView}&date=${nextCursor}`, { scroll: false }));
  };

  const byDay = useMemo(() => {
    const map = new Map<string, PostDTO[]>();
    for (const post of posts) {
      const when = whenOf(post);
      if (!when) continue;
      const { key } = localTime(when, tz);
      map.set(key, [...(map.get(key) ?? []), post]);
    }
    for (const list of map.values()) list.sort((a, b) => whenOf(a)!.localeCompare(whenOf(b)!));
    return map;
  }, [posts, tz]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const go = (delta: number) => navigate(view, view === "month" ? addMonths(cursor, delta) : addDays(cursor, delta * 7));

  const onDragStart = (e: DragStartEvent) => setDragging((e.active.data.current as { post: PostDTO }).post);

  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null);
    const post = (e.active.data.current as { post: PostDTO } | undefined)?.post;
    const target = e.over?.id ? String(e.over.id) : null;
    if (!post || !target) return;
    const [, key, hourRaw] = target.split(":");
    const current = post.scheduledAt ? localTime(post.scheduledAt, tz) : null;
    const hour = hourRaw !== undefined ? Number(hourRaw) : current?.hour ?? 10;
    const minute = current?.minute ?? 0;
    const scheduledAt = atLocal(key, hour, minute, tz);
    if (scheduledAt === post.scheduledAt) return;

    const moved = { ...post, scheduledAt };
    const prevPosts = posts;
    const prevUnscheduled = unscheduled;
    setPosts((list) => [...list.filter((p) => p.id !== post.id), moved]);
    setUnscheduled((list) => list.filter((p) => p.id !== post.id));
    setSelected(key);

    void reschedulePost({ id: post.id, scheduledAt }).then((res) => {
      if (!res.ok) {
        setPosts(prevPosts);
        setUnscheduled(prevUnscheduled);
        return void toast.error(res.error);
      }
      setPosts((list) => list.map((p) => (p.id === post.id ? res.data : p)));
      toast.success(`Moved to ${dayLabel(key, { weekday: "short", month: "short", day: "numeric" })} at ${localTime(scheduledAt, tz).label}`);
    });
  };

  const selectedPosts = byDay.get(selected) ?? [];

  return (
    <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={() => go(-1)} aria-label="Previous"><ChevronLeft /></Button>
          <Button variant="ghost" size="icon" onClick={() => go(1)} aria-label="Next"><ChevronRight /></Button>
        </div>
        <h2 className="min-w-[200px] text-xl font-semibold tracking-tight">{titleFor(view, cursor)}</h2>
        {loading && <Loader2 className="size-4 animate-spin text-fg-subtle" />}
        <Button size="sm" onClick={() => { navigate(view, today); setSelected(today); }}>Today</Button>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <SegmentedControl size="sm" value={colorBy} onChange={setColorBy} options={[{ value: "status", label: "By status" }, { value: "platform", label: "By platform" }]} />
          <SegmentedControl size="sm" value={view} onChange={(v) => navigate(v, v === "week" ? selected : cursor)} options={[{ value: "month", label: "Month" }, { value: "week", label: "Week" }]} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="glass overflow-hidden rounded-[var(--radius-lg)]">
          {view === "month" ? (
            <MonthGrid days={range.days} cursor={cursor} today={today} selected={selected} byDay={byDay} colorBy={colorBy} tz={tz} onSelect={setSelected} />
          ) : (
            <WeekGrid days={range.days} today={today} byDay={byDay} colorBy={colorBy} tz={tz} onSelect={setSelected} />
          )}
        </div>

        <aside className="space-y-5">
          <div className="glass rounded-[var(--radius-lg)]">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <p className="label-mono">{selected === today ? "Today" : "Selected day"}</p>
                <p className="text-[15px] font-semibold">{dayLabel(selected)}</p>
              </div>
              <Button size="sm" variant="primary" asChild><Link href={`/posts/new?date=${selected}`}><Plus />Post</Link></Button>
            </div>
            <div className="max-h-[420px] space-y-1.5 overflow-y-auto p-2">
              {selectedPosts.length === 0 ? (
                <p className="px-3 py-8 text-center text-[13px] text-fg-muted">Nothing planned. Drag a post here or create one.</p>
              ) : (
                selectedPosts.map((p) => <DayRow key={p.id} post={p} tz={tz} />)
              )}
            </div>
          </div>

          <UnscheduledTray posts={unscheduled} colorBy={colorBy} />
        </aside>
      </div>

      <DragOverlay dropAnimation={null}>{dragging && <Chip post={dragging} colorBy={colorBy} tz={tz} overlay />}</DragOverlay>
    </DndContext>
  );
}

function MonthGrid({ days, cursor, today, selected, byDay, colorBy, tz, onSelect }: { days: string[]; cursor: string; today: string; selected: string; byDay: Map<string, PostDTO[]>; colorBy: ColorBy; tz: string; onSelect: (key: string) => void }) {
  return (
    <div>
      <div className="grid grid-cols-7 border-b border-border">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="label-mono px-3 py-2.5">{d}</div>)}
      </div>
      <div className="grid grid-cols-7 grid-rows-6">
        {days.map((key) => (
          <MonthCell key={key} dayKey={key} inMonth={monthOf(key) === monthOf(cursor)} isToday={key === today} isSelected={key === selected} posts={byDay.get(key) ?? []} colorBy={colorBy} tz={tz} onSelect={onSelect} />
        ))}
      </div>
    </div>
  );
}

function MonthCell({ dayKey, inMonth, isToday, isSelected, posts, colorBy, tz, onSelect }: { dayKey: string; inMonth: boolean; isToday: boolean; isSelected: boolean; posts: PostDTO[]; colorBy: ColorBy; tz: string; onSelect: (key: string) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: `day:${dayKey}` });
  const shown = posts.slice(0, 3);
  return (
    <div
      ref={setNodeRef}
      onClick={() => onSelect(dayKey)}
      className={cn(
        "group relative min-h-16 cursor-pointer border-r border-b border-border p-1 transition-colors sm:min-h-[118px] sm:p-1.5 [&:nth-child(7n)]:border-r-0",
        !inMonth && "bg-black/20",
        isSelected && "bg-white/[0.035]",
        isOver && "bg-primary/10 ring-1 ring-primary/50 ring-inset",
      )}
    >
      <div className="mb-1 flex items-center justify-between px-1">
        <span className={cn("grid size-6 place-items-center rounded-full font-mono text-[11.5px]", isToday ? "bg-aurora font-semibold text-white" : inMonth ? "text-fg" : "text-fg-subtle")}>{Number(dayKey.slice(8))}</span>
        <Link href={`/posts/new?date=${dayKey}`} onClick={(e) => e.stopPropagation()} className="grid size-5 place-items-center rounded-md text-fg-subtle opacity-0 transition-opacity group-hover:opacity-100 hover:bg-surface-hover hover:text-fg" aria-label={`New post on ${dayKey}`}>
          <Plus className="size-3.5" />
        </Link>
      </div>
      <div className="flex flex-wrap gap-1 px-1 sm:hidden" aria-label={`${posts.length} post${posts.length === 1 ? "" : "s"}`}>
        {posts.slice(0, 4).map((p) => <span key={p.id} className="size-1.5 rounded-full" style={{ background: colorOf(p, colorBy) }} />)}
      </div>
      <div className="hidden space-y-1 sm:block">
        {shown.map((p) => <DraggableChip key={p.id} post={p} colorBy={colorBy} tz={tz} />)}
        {posts.length > shown.length && <p className="px-1.5 font-mono text-[10.5px] text-fg-subtle">+{posts.length - shown.length} more</p>}
      </div>
    </div>
  );
}

function WeekGrid({ days, today, byDay, colorBy, tz, onSelect }: { days: string[]; today: string; byDay: Map<string, PostDTO[]>; colorBy: ColorBy; tz: string; onSelect: (key: string) => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroller.current?.scrollTo({ top: 7 * 56 });
  }, []);
  return (
    <div>
      <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-border">
        <div />
        {days.map((key) => (
          <button key={key} type="button" onClick={() => onSelect(key)} className="flex flex-col items-center gap-0.5 py-2.5">
            <span className="label-mono">{dayLabel(key, { weekday: "short" })}</span>
            <span className={cn("grid size-7 place-items-center rounded-full font-mono text-[13px]", key === today ? "bg-aurora font-semibold text-white" : "text-fg")}>{Number(key.slice(8))}</span>
          </button>
        ))}
      </div>
      <div ref={scroller} className="max-h-[660px] overflow-y-auto">
        <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))]">
          {HOURS.map((hour) => (
            <WeekRow key={hour} hour={hour} days={days} byDay={byDay} colorBy={colorBy} tz={tz} />
          ))}
        </div>
      </div>
    </div>
  );
}

function WeekRow({ hour, days, byDay, colorBy, tz }: { hour: number; days: string[]; byDay: Map<string, PostDTO[]>; colorBy: ColorBy; tz: string }) {
  return (
    <>
      <div className="border-b border-border pt-1 pr-2 text-right font-mono text-[10.5px] text-fg-subtle">{String(hour).padStart(2, "0")}:00</div>
      {days.map((key) => (
        <WeekSlot key={key} dayKey={key} hour={hour} posts={(byDay.get(key) ?? []).filter((p) => localTime(whenOf(p)!, tz).hour === hour)} colorBy={colorBy} tz={tz} />
      ))}
    </>
  );
}

function WeekSlot({ dayKey, hour, posts, colorBy, tz }: { dayKey: string; hour: number; posts: PostDTO[]; colorBy: ColorBy; tz: string }) {
  const router = useRouter();
  const { setNodeRef, isOver } = useDroppable({ id: `slot:${dayKey}:${hour}` });
  return (
    <div
      ref={setNodeRef}
      onDoubleClick={() => router.push(`/posts/new?date=${dayKey}&time=${String(hour).padStart(2, "0")}:00`)}
      title="Double-click to plan a post"
      className={cn("min-h-14 space-y-1 border-b border-l border-border p-1 transition-colors", (hour < 7 || hour > 21) && "bg-black/15", isOver && "bg-primary/10 ring-1 ring-primary/50 ring-inset")}
    >
      {posts.map((p) => <DraggableChip key={p.id} post={p} colorBy={colorBy} tz={tz} />)}
    </div>
  );
}

function DraggableChip({ post, colorBy, tz }: { post: PostDTO; colorBy: ColorBy; tz: string }) {
  const locked = LOCKED.has(post.status);
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: post.id, data: { post }, disabled: locked });
  return (
    <div ref={setNodeRef} {...attributes} {...listeners} className={cn(isDragging && "opacity-30", !locked && "cursor-grab active:cursor-grabbing")} onClick={(e) => e.stopPropagation()}>
      <Chip post={post} colorBy={colorBy} tz={tz} />
    </div>
  );
}

function Chip({ post, colorBy, tz, overlay }: { post: PostDTO; colorBy: ColorBy; tz: string; overlay?: boolean }) {
  const color = colorOf(post, colorBy);
  const when = whenOf(post);
  return (
    <Link
      href={`/posts/${post.id}`}
      draggable={false}
      className={cn("flex items-center gap-1.5 overflow-hidden rounded-lg border px-1.5 py-1 text-[11.5px] transition-colors hover:bg-white/[0.08]", overlay && "w-52 shadow-2xl backdrop-blur")}
      style={{ borderColor: `color-mix(in oklab, ${color} 35%, transparent)`, background: `color-mix(in oklab, ${color} 14%, rgb(10 11 20 / 0.85))` }}
    >
      <span className="h-3.5 w-0.5 shrink-0 rounded-full" style={{ background: color }} />
      {when && <span className="shrink-0 font-mono text-[10px] text-fg-muted">{localTime(when, tz).label}</span>}
      <span className="min-w-0 flex-1 truncate font-medium">{post.title}</span>
      {post.platforms[0] && <PlatformGlyph platform={post.platforms[0]} size={13} />}
    </Link>
  );
}

function DayRow({ post, tz }: { post: PostDTO; tz: string }) {
  const cover = post.previewMedia[0];
  const when = whenOf(post);
  return (
    <Link href={`/posts/${post.id}`} className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-surface-hover">
      <span className="size-12 shrink-0 overflow-hidden rounded-lg border border-border bg-aurora-soft">
        {cover && (cover.kind === "video" ? <video src={`${cover.url}#t=0.5`} muted preload="metadata" className="size-full object-cover" /> : <img src={cover.url} alt="" className="size-full object-cover" />)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium">{post.title}</span>
        <span className="mt-1 flex items-center gap-2">
          {when && <span className="font-mono text-[10.5px] text-fg-muted">{localTime(when, tz).label}</span>}
          <PlatformStack platforms={post.platforms} size={15} max={4} />
        </span>
      </span>
      <PostStatusBadge status={post.status} />
    </Link>
  );
}

function UnscheduledTray({ posts, colorBy }: { posts: PostDTO[]; colorBy: ColorBy }) {
  const { employee } = useShell();
  return (
    <div className="glass rounded-[var(--radius-lg)]">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <Inbox className="size-4 text-fg-muted" />
        <p className="text-[14px] font-semibold">Not scheduled</p>
        <span className="ml-auto rounded-md bg-white/[0.05] px-1.5 font-mono text-[11px] text-fg-muted">{posts.length}</span>
      </div>
      <div className="max-h-[360px] space-y-1.5 overflow-y-auto p-2">
        {posts.length === 0 ? (
          <EmptyState className="border-0 py-8" icon={<CalendarDays />} title="All caught up" description="Every post has a slot." />
        ) : (
          <>
            <p className="px-2 pb-1 text-[11.5px] text-fg-subtle">Drag onto a day to schedule it.</p>
            {posts.map((p) => (
              <div key={p.id} className="flex items-center gap-1">
                <GripVertical className="size-3.5 shrink-0 text-fg-subtle" />
                <div className="min-w-0 flex-1"><DraggableChip post={p} colorBy={colorBy} tz={employee.timezone} /></div>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
