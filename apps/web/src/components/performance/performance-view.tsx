"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { BadgeCheck, Clock3, Gauge, Hourglass, MessageSquareQuote, PackageCheck, Send, Sparkles, Timer, Wallet } from "lucide-react";
import type { OutputKind, PerformanceRange, PerformanceReport } from "@riavelon/core/repos/performance";
import { getWorkType } from "@riavelon/core/work-types";
import { Badge, Card, EmptyState, SegmentedControl, StatCard, type BadgeTone } from "@/components/ui";
import { cn, formatUsd, plural, truncate } from "@/lib/utils";
import { ChartCard, compactNumber, DataTable, Legend, ORDINAL_BLUE, SERIES, shortDate } from "./chart-kit";
import { DailyColumns, HorizontalBars } from "./charts";

const OUTPUT_LABELS: Record<OutputKind, string> = { posts: "Posts", designs: "Designs", videos: "Videos", documents: "Documents" };
const OUTPUT_KINDS: OutputKind[] = ["posts", "designs", "videos", "documents"];
const FUNNEL_LABELS = { assigned: "Assigned", handed_in: "Handed in", approved: "Approved", first_time: "First-time approval" };
const PURPOSE_LABELS: Record<string, string> = {
  assignment: "Assignments",
  report: "Reports",
  onboarding: "Onboarding",
  image_generation: "AI images",
  stock_import: "Stock media",
};
const PROVIDER_LABELS: Record<string, string> = { anthropic: "Claude", gemini: "Gemini", openai: "OpenAI images", pexels: "Pexels" };

const percent = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);
const usd = (v: number) => (v > 0 && v < 0.01 ? "<$0.01" : formatUsd(v));

function duration(hours: number | null) {
  if (hours === null) return "—";
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${hours.toFixed(1)} h`;
  return `${(hours / 24).toFixed(1)} d`;
}

function outcome(item: PerformanceReport["recentHandIns"][number]): { label: string; tone: BadgeTone } {
  if (item.status === "done") return item.revisions === 0 ? { label: "Approved first time", tone: "success" } : { label: `Approved after ${plural(item.revisions, "revision")}`, tone: "primary" };
  if (item.status === "review") return { label: "Awaiting review", tone: "accent" };
  if (item.status === "cancelled") return { label: "Cancelled", tone: "neutral" };
  if (item.revisions > 0) return { label: "Changes requested", tone: "warning" };
  return { label: "In progress", tone: "neutral" };
}

export function PerformanceView({ report, employeeName, monthlySalary }: { report: PerformanceReport; employeeName: string; monthlySalary: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const { made, quality, cost } = report;
  const days = report.daily.map((d) => d.date);
  const empty = made.total === 0 && quality.handedIn === 0 && cost.total === 0;
  const share = cost.salaryBenchmark > 0 ? cost.total / cost.salaryBenchmark : null;

  const setRange = (range: string) => start(() => router.replace(`${pathname}?range=${range}`, { scroll: false }));

  return (
    <div className={cn("transition-opacity", pending && "opacity-60")}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-fg-muted">
          {shortDate(days[0])} – {shortDate(days[days.length - 1])} · {report.timezone}
        </p>
        <SegmentedControl
          value={String(report.range) as `${PerformanceRange}`}
          onChange={setRange}
          options={[
            { value: "7", label: "7 days" },
            { value: "30", label: "30 days" },
            { value: "90", label: "90 days" },
          ]}
        />
      </div>

      {empty && (
        <EmptyState
          icon={<Gauge />}
          title="No work in this period yet"
          description={`Assign work or add responsibilities and ${employeeName}'s output, quality and cost will show up here.`}
          className="mb-6 py-10"
        />
      )}

      <section aria-label="Key figures" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Deliverables made" value={compactNumber(made.total)} icon={<PackageCheck />} hint={OUTPUT_KINDS.map((k) => `${made[k]} ${OUTPUT_LABELS[k].toLowerCase()}`).join(" · ")} />
        <StatCard label="Posts published" value={compactNumber(report.published)} icon={<Send />} tone="accent" hint="Went live on your channels" />
        <StatCard
          label="First-time approval"
          value={percent(quality.firstTimeRate)}
          icon={<BadgeCheck />}
          tone="success"
          hint={quality.reviewed ? `${quality.approvedFirstTime} of ${quality.reviewed} reviewed hand-ins` : "Nothing reviewed yet"}
        />
        <StatCard
          label="Avg revision rounds"
          value={quality.avgRevisions === null ? "—" : quality.avgRevisions.toFixed(1)}
          icon={<Sparkles />}
          tone="pink"
          hint={quality.approved ? `Across ${plural(quality.approved, "approved assignment")}` : "No approvals yet"}
        />
        <StatCard label="On-time hand-ins" value={percent(quality.onTimeRate)} icon={<Clock3 />} tone="primary" hint={quality.withDue ? `${quality.onTime} of ${quality.withDue} with a deadline` : "No deadlines set"} />
        <StatCard label="Avg turnaround" value={duration(quality.avgTurnaroundHours)} icon={<Timer />} tone="accent" hint="From assigned to handed in" />
        <StatCard label="Hours saved" value={`≈ ${report.hoursSaved}`} icon={<Hourglass />} tone="warning" hint="Your estimate of a junior's time per deliverable" />
        <StatCard label="Riavelon cost" value={usd(cost.total)} icon={<Wallet />} tone="success" hint={`AI and tools · ${report.range} days`} />
      </section>

      <section aria-label="Cost compared with a junior" className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Card className="relative overflow-hidden p-6">
          <div className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-aurora opacity-15 blur-3xl" />
          <p className="label-mono">Cost vs. a hire</p>
          <p className="mt-3 text-[15px] text-fg-muted">
            {employeeName} cost <span className="font-mono text-2xl font-semibold text-fg">{usd(cost.total)}</span> over these {report.range} days, against{" "}
            <span className="font-mono text-2xl font-semibold text-fg">{formatUsd(cost.salaryBenchmark)}</span> for a junior on {formatUsd(monthlySalary)}/month.
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <CompareBar label={employeeName} value={cost.total} max={Math.max(cost.total, cost.salaryBenchmark)} color={SERIES.posts} />
            <CompareBar label="Junior salary" value={cost.salaryBenchmark} max={Math.max(cost.total, cost.salaryBenchmark)} color="#6a6f88" />
          </div>
          <p className="mt-5 text-[13px] text-fg-muted">
            {share === null ? "Set a salary benchmark in Settings → Employee to compare." : `That's ${share < 0.001 && share > 0 ? "<0.1" : (share * 100).toFixed(1)}% of the salary, before the ${report.hoursSaved} hours of work it replaced.`}
          </p>
        </Card>

        <ChartCard
          title="Where the money went"
          description="AI and tool spend by kind of work"
          table={<DataTable columns={["Purpose", "Spend"]} rows={cost.byPurpose.map((r) => [PURPOSE_LABELS[r.key] ?? r.key, usd(r.cost)])} />}
        >
          {cost.byPurpose.length ? (
            <>
              <HorizontalBars
                ariaLabel="Spend by purpose"
                format={usd}
                rows={cost.byPurpose.slice(0, 6).map((r) => ({ key: r.key, label: PURPOSE_LABELS[r.key] ?? r.key, value: r.cost, color: SERIES.posts }))}
              />
              <p className="mt-3 text-xs text-fg-subtle">By provider: {cost.byProvider.map((p) => `${PROVIDER_LABELS[p.key] ?? p.key} ${usd(p.cost)}`).join(" · ")}</p>
            </>
          ) : (
            <p className="py-8 text-center text-[13px] text-fg-subtle">No spend in this period.</p>
          )}
        </ChartCard>
      </section>

      <section aria-label="Output and spend over time" className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <ChartCard
          title="Output per day"
          description="Deliverables Riavelon created, by kind"
          legend={<Legend items={OUTPUT_KINDS.map((k) => ({ label: OUTPUT_LABELS[k], color: SERIES[k] }))} />}
          table={<DataTable columns={["Day", ...OUTPUT_KINDS.map((k) => OUTPUT_LABELS[k])]} rows={report.daily.map((d) => [shortDate(d.date), ...OUTPUT_KINDS.map((k) => d[k])])} />}
        >
          <DailyColumns
            ariaLabel="Deliverables created per day, stacked by kind"
            days={days}
            format={compactNumber}
            series={OUTPUT_KINDS.map((k) => ({ key: k, label: OUTPUT_LABELS[k], color: SERIES[k], values: report.daily.map((d) => d[k]) }))}
          />
        </ChartCard>
        <ChartCard
          title="Spend per day"
          description="AI and tool costs"
          table={<DataTable columns={["Day", "Spend"]} rows={report.daily.map((d) => [shortDate(d.date), usd(d.spend)])} />}
        >
          <DailyColumns
            ariaLabel="Spend per day in US dollars"
            days={days}
            format={(v) => (v === 0 ? "$0" : v < 1 ? `$${v.toFixed(2)}` : `$${compactNumber(Math.round(v))}`)}
            series={[{ key: "spend", label: "Spend", color: SERIES.posts, values: report.daily.map((d) => d.spend) }]}
          />
        </ChartCard>
      </section>

      <section aria-label="Approval and work mix" className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title="Approval funnel"
          description="Assignments created in this period and how far they got"
          table={<DataTable columns={["Stage", "Assignments"]} rows={report.funnel.map((f) => [FUNNEL_LABELS[f.key], f.value])} />}
        >
          <HorizontalBars
            ariaLabel="Approval funnel"
            labelWidth={148}
            format={compactNumber}
            rows={report.funnel.map((f, i) => ({
              key: f.key,
              label: FUNNEL_LABELS[f.key],
              value: f.value,
              color: ORDINAL_BLUE[i],
              note: i > 0 && report.funnel[0].value ? `${Math.round((f.value / report.funnel[0].value) * 100)}% of assigned` : undefined,
            }))}
          />
        </ChartCard>
        <ChartCard
          title="Work mix"
          description="Assignments by kind of work"
          table={<DataTable columns={["Kind", "Assignments"]} rows={report.mix.map((m) => [getWorkType(m.type).label, m.count])} />}
        >
          {report.mix.length ? (
            <HorizontalBars
              ariaLabel="Assignments by kind of work"
              format={compactNumber}
              rows={report.mix.map((m) => ({ key: m.type, label: getWorkType(m.type).label, value: m.count, color: SERIES.posts }))}
            />
          ) : (
            <p className="py-8 text-center text-[13px] text-fg-subtle">No assignments created in this period.</p>
          )}
        </ChartCard>
      </section>

      <section aria-label="Recent work and feedback" className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card className="p-5">
          <h3 className="text-[15px] font-semibold tracking-tight">Recent hand-ins</h3>
          {report.recentHandIns.length ? (
            <ul className="mt-3 flex flex-col">
              {report.recentHandIns.map((item) => {
                const o = outcome(item);
                return (
                  <li key={item.id} className="border-t border-border first:border-t-0">
                    <Link href={`/assignments/${item.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-surface-hover">
                      <span className="font-mono text-xs text-fg-subtle">#{item.number}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium">{item.title}</span>
                        <span className="block text-xs text-fg-subtle">
                          {getWorkType(item.type).label} · {shortDate(item.handedInAt.slice(0, 10))}
                        </span>
                      </span>
                      <Badge tone={o.tone} dot>
                        {o.label}
                      </Badge>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-6 text-[13px] text-fg-subtle">Nothing handed in during this period.</p>
          )}
        </Card>

        <Card className="flex flex-col p-5">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-[15px] font-semibold tracking-tight">Your feedback</h3>
            <Link href="/handbook" className="text-right text-xs text-fg-muted hover:text-fg">
              <span className="block font-mono text-lg font-semibold text-fg">{report.preferences.total}</span>
              learned preferences{report.preferences.learned ? ` (+${report.preferences.learned})` : ""}
            </Link>
          </div>
          {report.feedback.length ? (
            <ul className="mt-3 flex flex-col gap-2.5">
              {report.feedback.map((f) => (
                <li key={f.id} className="rounded-xl border border-border bg-white/[0.02] p-3">
                  <p className="flex gap-2 text-[13px] leading-relaxed">
                    <MessageSquareQuote className="mt-0.5 size-3.5 shrink-0 text-pink" aria-hidden />
                    {truncate(f.body, 220)}
                  </p>
                  <Link href={`/assignments/${f.assignmentId}`} className="mt-1.5 block truncate pl-5.5 text-xs text-fg-subtle hover:text-fg">
                    #{f.number} {f.title} · {shortDate(f.createdAt.slice(0, 10))}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-6 text-[13px] text-fg-subtle">No change requests in this period.</p>
          )}
        </Card>
      </section>
    </div>
  );
}

function CompareBar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const width = max > 0 ? Math.max(value > 0 ? 0.6 : 0, (value / max) * 100) : 0;
  return (
    <div className="grid grid-cols-[104px_1fr_auto] items-center gap-3">
      <span className="truncate text-xs text-fg-muted">{label}</span>
      <div className="h-[18px] rounded-r-[4px] bg-white/[0.03]">
        <div className="h-full rounded-r-[4px] transition-[width] duration-700" style={{ width: `${width}%`, background: color }} />
      </div>
      <span className="w-20 text-right font-mono text-xs">{usd(value)}</span>
    </div>
  );
}
