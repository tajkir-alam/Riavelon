import Link from "next/link";
import { formatDistanceToNowStrict } from "date-fns";
import { Ban, Laptop, MailWarning, ShieldCheck, Smartphone, Tablet } from "lucide-react";
import { Badge } from "@/components/ui";
import type { AdminUserRow, AdminWorkspaceRow } from "@/features/admin/queries";
import { describeDevice } from "@/lib/user-agent";
import { Initials } from "./initials";
import { UserActions } from "./user-actions";
import { WorkspaceActions } from "./workspace-actions";

export const ago = (iso: string | null) => (iso ? formatDistanceToNowStrict(new Date(iso), { addSuffix: true }) : "Never");

export function DeviceLabel({ userAgent }: { userAgent: string | null }) {
  const device = describeDevice(userAgent);
  const Icon = device.kind === "phone" ? Smartphone : device.kind === "tablet" ? Tablet : Laptop;
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <Icon className="size-3.5 shrink-0 text-fg-subtle" />
      <span className="truncate">{device.label}</span>
    </span>
  );
}

export function UserBadges({ user }: { user: Pick<AdminUserRow, "role" | "banned" | "emailVerified"> }) {
  return (
    <>
      {user.role === "superadmin" && <Badge tone="primary"><ShieldCheck /> Super admin</Badge>}
      {user.banned && <Badge tone="danger"><Ban /> Suspended</Badge>}
      {!user.emailVerified && <Badge tone="warning"><MailWarning /> Unverified</Badge>}
    </>
  );
}

const USER_GRID = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 lg:grid-cols-[minmax(0,2.4fr)_minmax(0,0.7fr)_minmax(0,1.3fr)_minmax(0,1fr)_2rem]";

export function UserTable({ users, selfId, empty }: { users: AdminUserRow[]; selfId: string; empty: string }) {
  if (!users.length) return <p className="rounded-2xl border border-dashed border-border-strong p-8 text-center text-sm text-fg-muted">{empty}</p>;
  return (
    <div className="overflow-hidden rounded-2xl border border-border">
      <div className={`${USER_GRID} hidden border-b border-border bg-white/[0.02] px-4 py-2.5 lg:grid`}>
        {["Account", "Workspaces", "Last active", "Joined", ""].map((h, i) => <span key={i} className="label-mono">{h}</span>)}
      </div>
      <ul className="divide-y divide-border">
        {users.map((u) => (
          <li key={u.id} className={`${USER_GRID} bg-white/[0.015] px-4 py-3 transition-colors hover:bg-white/[0.03]`}>
            <Link href={`/admin/users/${u.id}`} className="flex min-w-0 items-center gap-3">
              <Initials name={u.name} />
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                  <span className="truncate">{u.name}</span>
                  {u.id === selfId && <span className="text-xs text-fg-subtle">(you)</span>}
                  <UserBadges user={u} />
                </span>
                <span className="block truncate text-xs text-fg-muted">{u.email}</span>
              </span>
            </Link>
            <span className="row-span-2 self-center justify-self-end lg:order-last lg:row-span-1">
              <UserActions user={u} self={u.id === selfId} />
            </span>
            <span className="col-start-1 flex min-w-0 flex-wrap gap-x-3 gap-y-0.5 pl-12 text-xs text-fg-muted lg:contents lg:pl-0 lg:text-[13px]">
              <span className="lg:text-fg">{u.workspaces}<span className="lg:hidden"> workspace{u.workspaces === 1 ? "" : "s"}</span></span>
              <span className="flex min-w-0 flex-col">
                <span>{ago(u.lastActiveAt)}</span>
                <span className="hidden text-xs text-fg-subtle lg:block"><DeviceLabel userAgent={u.lastUserAgent} /></span>
              </span>
              <span><span className="lg:hidden">joined </span>{ago(u.createdAt)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const WS_GRID = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1.6fr)_minmax(0,0.6fr)_minmax(0,0.7fr)_minmax(0,0.6fr)_minmax(0,0.7fr)_2rem]";

export function WorkspaceTable({ workspaces, selfId, empty }: { workspaces: AdminWorkspaceRow[]; selfId: string; empty: string }) {
  if (!workspaces.length) return <p className="rounded-2xl border border-dashed border-border-strong p-8 text-center text-sm text-fg-muted">{empty}</p>;
  return (
    <div className="overflow-hidden rounded-2xl border border-border">
      <div className={`${WS_GRID} hidden border-b border-border bg-white/[0.02] px-4 py-2.5 lg:grid`}>
        {["Workspace", "Owner", "Members", "Assignments", "Posts", "AI this month", ""].map((h, i) => <span key={i} className="label-mono">{h}</span>)}
      </div>
      <ul className="divide-y divide-border">
        {workspaces.map((w) => (
          <li key={w.id} className={`${WS_GRID} bg-white/[0.015] px-4 py-3 transition-colors hover:bg-white/[0.03]`}>
            <Link href={`/admin/workspaces/${w.id}`} className="min-w-0">
              <span className="block truncate text-sm font-medium">{w.name}</span>
              <span className="block truncate text-xs text-fg-muted">created {ago(w.createdAt)}</span>
            </Link>
            <span className="row-span-2 self-center justify-self-end lg:order-last lg:row-span-1">
              <WorkspaceActions workspace={w} owner={w.owner} selfId={selfId} />
            </span>
            <span className="col-start-1 flex min-w-0 flex-wrap gap-x-3 gap-y-0.5 text-xs text-fg-muted lg:contents lg:text-[13px]">
              {w.owner ? (
                <Link href={`/admin/users/${w.owner.id}`} className="min-w-0 hover:text-fg">
                  <span className="truncate lg:block lg:text-fg">{w.owner.name}</span>
                  <span className="hidden truncate text-xs text-fg-subtle lg:block">{w.owner.email}</span>
                </Link>
              ) : (
                <span className="text-warning">No owner</span>
              )}
              <span className="font-mono">{w.members}<span className="font-sans lg:hidden"> member{w.members === 1 ? "" : "s"}</span></span>
              <span className="font-mono">{w.assignments}<span className="font-sans lg:hidden"> assignments</span></span>
              <span className="font-mono">{w.posts}<span className="font-sans lg:hidden"> posts</span></span>
              <span className="font-mono">${w.aiSpendMonth.toFixed(2)}<span className="font-sans lg:hidden"> AI</span></span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
