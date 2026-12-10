import type { Metadata } from "next";
import Link from "next/link";
import { ListChecks, Plus } from "lucide-react";
import { listPosts } from "@riavelon/core/repos/posts";
import { getEmployee } from "@riavelon/core/settings";
import { calendarRange, isDayKey, todayKey, type CalendarView as View } from "@/components/calendar/calendar-utils";
import { CalendarView } from "@/components/calendar/calendar-view";
import { Button, Page, PageHeader } from "@/components/ui";
import { toPostDTOs } from "@/features/posts/queries";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Calendar" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ view?: string; date?: string }> }) {
  const { workspace } = await requireWorkspace();
  const [employee, params] = await Promise.all([getEmployee(workspace.id), searchParams]);
  const view: View = params.view === "week" ? "week" : "month";
  const date = isDayKey(params.date) ? params.date : todayKey(employee.timezone);
  const range = calendarRange(view, date, employee.timezone);

  const [scheduled, open] = await Promise.all([
    listPosts(workspace.id, { from: new Date(range.from), to: new Date(range.to), onCalendar: true, limit: 600 }),
    listPosts(workspace.id, { statuses: ["draft", "in_review", "changes_requested", "approved"], limit: 200 }),
  ]);
  const [posts, unscheduled] = await Promise.all([toPostDTOs(workspace.id, scheduled), toPostDTOs(workspace.id, open.filter((p) => !p.scheduledAt))]);

  return (
    <Page wide>
      <PageHeader
        eyebrow="Output"
        title="Content calendar"
        description={`Everything planned and published, in ${employee.name}'s timezone (${employee.timezone}). Drag posts to move them.`}
        actions={
          <>
            <Button asChild><Link href="/posts"><ListChecks />All posts</Link></Button>
            <Button variant="primary" asChild><Link href={`/posts/new?date=${date}`}><Plus />New post</Link></Button>
          </>
        }
      />
      <CalendarView initialPosts={posts} unscheduled={unscheduled} initialView={view} initialDate={date} />
    </Page>
  );
}
