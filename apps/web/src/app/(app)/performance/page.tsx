import type { Metadata } from "next";
import { getPerformance, PERFORMANCE_RANGES, type PerformanceRange } from "@riavelon/core/repos/performance";
import { getEmployee } from "@riavelon/core/settings";
import { PerformanceView } from "@/components/performance/performance-view";
import { Page, PageHeader } from "@/components/ui";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Performance" };

function parseRange(value: string | undefined): PerformanceRange {
  const n = Number(value);
  return (PERFORMANCE_RANGES as readonly number[]).includes(n) ? (n as PerformanceRange) : 30;
}

export default async function PerformancePage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const { workspace } = await requireWorkspace();
  const range = parseRange((await searchParams).range);
  const [report, employee] = await Promise.all([getPerformance(workspace.id, range), getEmployee(workspace.id)]);

  return (
    <Page>
      <PageHeader
        eyebrow="Management"
        title="Performance"
        description={`${employee.name}'s performance review: what was delivered, how often it was right the first time, and what it cost compared with a junior hire.`}
      />
      <PerformanceView report={report} employeeName={employee.name} monthlySalary={employee.monthlySalary} />
    </Page>
  );
}
