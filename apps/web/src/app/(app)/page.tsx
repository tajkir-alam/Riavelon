import type { Metadata } from "next";
import Link from "next/link";
import { formatDistanceToNowStrict } from "date-fns";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AlertTriangle, ArrowRight, CircleDollarSign, Clock4, HelpCircle, KeyRound, PackageCheck, Rocket, Sparkles, ThumbsUp } from "lucide-react";
import { PLATFORMS } from "@riavelon/core/domain";
import { isOnShift } from "@riavelon/core/shift";
import { getEmployee } from "@riavelon/core/settings";
import { getWorkType } from "@riavelon/core/work-types";
import { AssignButton } from "@/components/assignments/assign-button";
import { WORK_HUES, WORK_ICONS } from "@/components/assignments/meta";
import { RiavelonOrb } from "@/components/riavelon/orb";
import { LiveRefresh } from "@/components/shell/live-refresh";
import { Badge, Button, Page, StatCard } from "@/components/ui";
import { loadDesk } from "@/features/desk/queries";
import { getToolsStatus } from "@/features/shell/queries";
import { cn, formatUsd } from "@/lib/utils";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Desk" };

function greeting(hour: number) {
  if (hour < 5) return "Working late";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default async function DeskPage() {
  const { user, workspace } = await requireWorkspace();
  const employee = await getEmployee(workspace.id);
  const [desk, tools] = await Promise.all([loadDesk(workspace.id, employee), getToolsStatus(workspace.id)]);
  const tz = employee.timezone;
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hour12: false }).format(new Date())) % 24;
  const onShift = isOnShift(employee.workStart, employee.workEnd, tz);
  const working = desk.active.filter((a) => a.working);
  const attention = desk.review.length + desk.waiting.length + desk.failedPosts.length + desk.problems.length;
  const firstName = user.name.split(" ")[0] || user.name;
  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());

  const status = working.length
    ? `Working on ${working[0].currentStep ? `“${working[0].currentStep}”` : `#${working[0].number}`}${working.length > 1 ? ` and ${working.length - 1} more` : ""}`
    : desk.active.length
      ? `${desk.active.length} assignment${desk.active.length === 1 ? "" : "s"} queued`
      : attention
        ? "Waiting on you"
        : "Free for new work";

  return (
    <Page>
      <LiveRefresh active={desk.active.length > 0} intervalMs={5000} />

      <section className="glass-strong relative mb-7 overflow-hidden rounded-[var(--radius-xl)] p-6 sm:p-8">
        <div className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-aurora opacity-25 blur-3xl" />
        <div className="relative flex flex-col items-start gap-5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-6">
          <RiavelonOrb size={76} hue={employee.hue} state={working.length ? "working" : onShift ? "idle" : "offline"} />
          <div className="min-w-0 flex-1">
            <p className="label-mono mb-2">{new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "long", day: "numeric", month: "long" }).format(new Date())}</p>
            <h1 className="text-2xl leading-tight font-semibold tracking-tight sm:text-[30px]">
              {greeting(hour)}, {firstName}.
            </h1>
            <p className="mt-1.5 text-[15px] text-fg-muted">
              <span className="text-fg">{employee.name}</span> · {status}
              {attention > 0 && (
                <>
                  {" "}· <span className="text-warning">{attention} thing{attention === 1 ? "" : "s"} need{attention === 1 ? "s" : ""} you</span>
                </>
              )}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px]">
              <Badge tone={onShift ? "success" : "neutral"} dot>
                {onShift ? `On shift until ${employee.workEnd}` : `Off shift · back at ${employee.workStart}`}
              </Badge>
              <Badge tone="primary">{{ supervised: "Supervised", trusted: "Trusted", autonomous: "Autonomous" }[employee.trust]}</Badge>
            </div>
          </div>
          <AssignButton size="lg" />
        </div>
      </section>

      {tools === "missing" && (
        <Link href="/settings/tools" className="glass glow-border mb-7 flex items-center gap-4 rounded-[var(--radius-lg)] p-4 transition-colors hover:bg-white/[0.03]">
          <span className="grid size-10 place-items-center rounded-xl bg-warning/15 text-warning">
            <KeyRound className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold">{employee.name} can&apos;t start yet</span>
            <span className="block text-[13px] text-fg-muted">Add a Claude API key in Settings → Tools. It&apos;s the brain {employee.name} works with, billed to your Anthropic account.</span>
          </span>
          <ArrowRight className="size-4 text-fg-subtle" />
        </Link>
      )}

      <div className="mb-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Shipped this week" value={desk.stats.shipped} icon={<Rocket />} hint="Published posts and approved graphics, videos, documents" />
        <StatCard label="Approved first time" value={desk.stats.approved ? `${Math.round((desk.stats.approvedFirstTime / desk.stats.approved) * 100)}%` : "—"} icon={<ThumbsUp />} tone="success" hint={`${desk.stats.approved} approved this week`} />
        <StatCard label="Hours saved" value={desk.stats.hoursSaved} icon={<Clock4 />} tone="accent" hint="This week, from your time estimates" />
        <StatCard
          label="AI spend"
          value={formatUsd(desk.stats.spend)}
          icon={<CircleDollarSign />}
          tone={desk.stats.budget && desk.stats.spend > desk.stats.budget * 0.8 ? "warning" : "pink"}
          hint={desk.stats.budget ? `of ${formatUsd(desk.stats.budget)} this month` : "this month"}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Needs your attention" count={attention} empty="Nothing needs you right now.">
            {desk.review.map((a) => (
              <Row key={a.id} href={`/review?id=${a.id}`} icon={<PackageCheck />} tone="accent" title={`Review #${a.number} ${a.title}`} meta={`Handed in ${a.handedInAt ? formatDistanceToNowStrict(a.handedInAt, { addSuffix: true }) : ""} · ${a.deliverables.length} item${a.deliverables.length === 1 ? "" : "s"}`} cta="Review" />
            ))}
            {desk.waiting.map((a) => (
              <Row key={a.id} href={`/assignments/${a.id}`} icon={<HelpCircle />} tone="warning" title={`#${a.number} ${a.title}`} meta={`${employee.name} is waiting on you`} cta="Answer" />
            ))}
            {desk.failedPosts.map((p) => (
              <Row key={p.id} href={`/posts/${p.id}`} icon={<AlertTriangle />} tone="danger" title={`Publishing failed: ${p.title}`} meta={p.platforms.map((x) => PLATFORMS[x].label).join(", ")} cta="Fix" />
            ))}
            {desk.problems.map((p) => (
              <Row key={p.id} href={p.href ?? "/inbox"} icon={<CircleDollarSign />} tone="warning" title={p.title} meta={p.body} cta="Open" />
            ))}
          </Panel>

          <Panel title="In progress" count={desk.active.length} empty={`${employee.name} has nothing in progress.`} action={<Link href="/assignments" className="text-[12.5px] text-accent hover:underline">All assignments</Link>}>
            {desk.active.map((a) => {
              const Icon = WORK_ICONS[a.type];
              return (
                <Link key={a.id} href={`/assignments/${a.id}`} className="flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors hover:bg-white/[0.03]">
                  <span className="grid size-8 shrink-0 place-items-center rounded-xl" style={{ background: `${WORK_HUES[a.type]}1f`, color: WORK_HUES[a.type] }}>
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium">
                      <span className="mr-1.5 font-mono text-fg-subtle">#{a.number}</span>
                      {a.title}
                    </span>
                    <span className={cn("mt-0.5 flex items-center gap-1.5 truncate text-[12px]", a.working ? "text-[#c9c1ff]" : "text-fg-subtle")}>
                      {a.working && <RiavelonOrb size={12} hue={employee.hue} state="working" />}
                      {a.working ? (a.currentStep ?? "Working…") : a.status === "todo" ? "Queued" : getWorkType(a.type).label}
                    </span>
                  </span>
                </Link>
              );
            })}
          </Panel>

          {desk.starters.length > 0 && (
            <section className="glass rounded-[var(--radius-lg)] p-5">
              <h2 className="mb-1 flex items-center gap-2 text-[15px] font-semibold">
                <Sparkles className="size-4 text-primary" />
                {employee.name}&apos;s suggestions for week one
              </h2>
              <p className="mb-4 text-[13px] text-fg-muted">Proposed after reading your handbook. Assign one to get started.</p>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {desk.starters.map((s) => {
                  const Icon = WORK_ICONS[s.type];
                  return (
                    <div key={s.title} className="flex flex-col rounded-2xl border border-border bg-white/[0.02] p-4">
                      <span className="mb-2 inline-flex items-center gap-1.5 text-[12px]" style={{ color: WORK_HUES[s.type] }}>
                        <Icon className="size-3.5" />
                        {getWorkType(s.type).label}
                      </span>
                      <p className="text-[14px] font-semibold">{s.title}</p>
                      <p className="mt-1 mb-4 text-[12.5px] text-fg-muted">{s.why}</p>
                      <AssignButton size="sm" variant="secondary" className="mt-auto w-fit" preset={{ type: s.type, title: s.title, instructions: s.instructions }}>
                        Assign this
                        <ArrowRight />
                      </AssignButton>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <section className="glass rounded-[var(--radius-lg)] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">This week</h2>
              <Link href="/calendar" className="text-[12.5px] text-accent hover:underline">
                Calendar
              </Link>
            </div>
            <ol className="flex flex-col gap-1">
              {desk.days.map((day) => {
                const key = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(day.date);
                const isToday = key === todayKey;
                return (
                  <li key={key} className={cn("flex gap-3 rounded-xl px-2.5 py-2", isToday && "bg-white/[0.04]")}>
                    <span className={cn("w-10 shrink-0 text-center", isToday ? "text-fg" : "text-fg-subtle")}>
                      <span className="block text-[10.5px] tracking-wider uppercase">{new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short" }).format(day.date)}</span>
                      <span className="block font-mono text-[16px] font-semibold">{new Intl.DateTimeFormat("en-GB", { timeZone: tz, day: "numeric" }).format(day.date)}</span>
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col justify-center gap-1">
                      {day.posts.length ? (
                        day.posts.slice(0, 3).map((p) => (
                          <Link key={p.id} href={`/posts/${p.id}`} className="flex items-center gap-2 truncate text-[12.5px] hover:text-accent">
                            <span className="flex shrink-0 -space-x-1">
                              {p.platforms.slice(0, 3).map((x) => (
                                <span key={x} className="size-2 rounded-full ring-1 ring-black" style={{ background: PLATFORMS[x].color }} />
                              ))}
                            </span>
                            <span className="font-mono text-[11px] text-fg-subtle">{new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(p.scheduledAt!)}</span>
                            <span className={cn("truncate", p.status === "published" ? "text-fg-muted line-through decoration-success/60" : "")}>{p.title}</span>
                          </Link>
                        ))
                      ) : (
                        <span className="text-[12px] text-fg-subtle">—</span>
                      )}
                      {day.posts.length > 3 && <span className="text-[11px] text-fg-subtle">+{day.posts.length - 3} more</span>}
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>

          <section className="glass rounded-[var(--radius-lg)] p-5">
            <div className="mb-3 flex items-center gap-2.5">
              <RiavelonOrb size={26} hue={employee.hue} />
              <h2 className="text-[15px] font-semibold">Latest report</h2>
              {desk.report && <span className="ml-auto text-[11.5px] text-fg-subtle">{formatDistanceToNowStrict(desk.report.createdAt, { addSuffix: true })}</span>}
            </div>
            {desk.report ? (
              <>
                <div className="prose-riavelon relative max-h-64 overflow-hidden text-[13px]">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{desk.report.body}</ReactMarkdown>
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0b0c14] to-transparent" />
                </div>
                <Button asChild variant="ghost" size="sm" className="mt-2">
                  <Link href={`/inbox?item=${desk.report.id}`}>
                    Read the report
                    <ArrowRight />
                  </Link>
                </Button>
              </>
            ) : (
              <p className="text-[13px] text-fg-muted">
                {employee.name} sends an end-of-day report at {employee.workEnd} on weekdays and a weekly recap on Fridays.
              </p>
            )}
          </section>
        </aside>
      </div>
    </Page>
  );
}

function Panel({ title, count, empty, action, children }: { title: string; count: number; empty: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="glass rounded-[var(--radius-lg)] p-5">
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {count > 0 && <span className="font-mono text-[12px] text-fg-subtle">{count}</span>}
        <span className="ml-auto">{action}</span>
      </div>
      {count ? <div className="-mx-2 flex flex-col">{children}</div> : <p className="py-3 text-[13px] text-fg-subtle">{empty}</p>}
    </section>
  );
}

function Row({ href, icon, tone, title, meta, cta }: { href: string; icon: React.ReactNode; tone: "accent" | "warning" | "danger"; title: string; meta: string; cta: string }) {
  const toneClass = { accent: "bg-accent/12 text-accent", warning: "bg-warning/12 text-warning", danger: "bg-danger/12 text-danger" }[tone];
  return (
    <Link href={href} className="group flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors hover:bg-white/[0.03]">
      <span className={cn("grid size-8 shrink-0 place-items-center rounded-xl [&_svg]:size-4", toneClass)}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-medium">{title}</span>
        <span className="block truncate text-[12px] text-fg-subtle">{meta}</span>
      </span>
      <span className="text-[12.5px] font-medium text-fg-muted transition-colors group-hover:text-fg">{cta} →</span>
    </Link>
  );
}
