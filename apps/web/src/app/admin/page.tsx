import Link from "next/link";
import { ArrowRight, Building2, Clapperboard, DollarSign, ListChecks, Ban, Send, Users, Wifi } from "lucide-react";
import { Button, Card, CardContent, CardHeader, CardTitle, Page, PageHeader, StatCard } from "@/components/ui";
import { UserTable, WorkspaceTable } from "@/components/admin/rows";
import { getPlatformStats, listUsers, listWorkspaces } from "@/features/admin/queries";
import { requireSuperAdmin } from "@/server/session";

export const metadata = { title: "Overview" };

export default async function AdminOverviewPage() {
  const session = await requireSuperAdmin();
  const [stats, users, workspaces] = await Promise.all([getPlatformStats(), listUsers({}), listWorkspaces({})]);

  return (
    <Page>
      <PageHeader eyebrow="Super admin" title="Platform overview" description="Everyone who has signed up, every workspace, and what Riavelon is doing across all of them." />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Accounts" value={stats.users} hint={`+${stats.newUsers7d} in the last 7 days`} icon={<Users />} />
        <StatCard label="Workspaces" value={stats.workspaces} hint={`${stats.superAdmins} super admin${stats.superAdmins === 1 ? "" : "s"}`} icon={<Building2 />} tone="accent" />
        <StatCard label="Signed in now" value={stats.activeSessions} hint="Active sessions" icon={<Wifi />} tone="success" />
        <StatCard label="Suspended" value={stats.suspended} hint="Can't sign in" icon={<Ban />} tone="warning" />
        <StatCard label="Assignments" value={stats.assignments} hint="All time" icon={<ListChecks />} tone="pink" />
        <StatCard label="Posts published" value={stats.postsPublished} hint="All time" icon={<Send />} />
        <StatCard label="Designs · videos" value={`${stats.designs} · ${stats.videos}`} hint="All time" icon={<Clapperboard />} tone="accent" />
        <StatCard label="AI spend" value={`$${stats.aiSpendMonth.toFixed(2)}`} hint="This month, all workspaces" icon={<DollarSign />} tone="success" />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle>Newest accounts</CardTitle>
            <Button asChild variant="ghost" size="sm"><Link href="/admin/users">All {stats.users} <ArrowRight /></Link></Button>
          </CardHeader>
          <CardContent>
            <UserTable users={users.users.slice(0, 6)} selfId={session.user.id} empty="No one has signed up yet." />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle>Newest workspaces</CardTitle>
            <Button asChild variant="ghost" size="sm"><Link href="/admin/workspaces">All {stats.workspaces} <ArrowRight /></Link></Button>
          </CardHeader>
          <CardContent>
            <WorkspaceTable workspaces={workspaces.workspaces.slice(0, 6)} selfId={session.user.id} empty="No workspaces yet." />
          </CardContent>
        </Card>
      </div>
    </Page>
  );
}
