import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import { ArrowLeft, Building2, MonitorSmartphone } from "lucide-react";
import { Badge, Card, CardContent, CardHeader, CardTitle, Page } from "@/components/ui";
import { Initials } from "@/components/admin/initials";
import { ago, DeviceLabel, UserBadges } from "@/components/admin/rows";
import { UserActions } from "@/components/admin/user-actions";
import { SignInAsButton } from "@/components/admin/workspace-actions";
import { getUserDetail } from "@/features/admin/queries";
import { describeIp } from "@/lib/user-agent";
import { requireSuperAdmin } from "@/server/session";

export const metadata = { title: "Account" };

const ROLE_TONE = { owner: "primary", admin: "accent", member: "neutral" } as const;

export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSuperAdmin();
  const user = await getUserDetail((await params).id);
  if (!user) notFound();
  const self = user.id === session.user.id;
  const full = (iso: string) => format(new Date(iso), "d MMM yyyy, HH:mm");

  const facts: [string, React.ReactNode][] = [
    ["Email", <span key="e" className="break-all">{user.email}</span>],
    ["Email verified", user.emailVerified ? "Yes" : "Not yet"],
    ["Platform role", user.role === "superadmin" ? "Super admin" : "User"],
    ["Signs in with", user.signInMethods.join(", ") || "Nothing set up"],
    ["Joined", full(user.createdAt)],
    ["Last active", user.lastActiveAt ? `${ago(user.lastActiveAt)} · ${full(user.lastActiveAt)}` : "Never"],
  ];
  if (user.banned) {
    facts.push(["Suspended", user.banExpires ? `Until ${full(user.banExpires)}` : "Until restored"]);
    facts.push(["Reason", user.banReason || "None given"]);
  }

  return (
    <Page>
      <Link href="/admin/users" className="mb-5 inline-flex items-center gap-1.5 text-[13px] text-fg-muted hover:text-fg">
        <ArrowLeft className="size-4" /> All users
      </Link>

      <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-center">
        <Initials name={user.name} className="size-14 text-base" />
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight sm:text-[28px]">
            <span className="min-w-0 wrap-break-word">{user.name}</span>
            {self && <span className="text-sm font-normal text-fg-subtle">(you)</span>}
          </h1>
          <p className="mt-1 break-all text-sm text-fg-muted">{user.email}</p>
          <div className="mt-2 flex flex-wrap gap-1.5"><UserBadges user={user} /></div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!self && user.role !== "superadmin" && !user.banned && <SignInAsButton user={{ id: user.id, name: user.name }} size="md" />}
          <UserActions user={{ id: user.id, name: user.name, email: user.email, role: user.role, banned: user.banned, emailVerified: user.emailVerified }} self={self} trigger="button" showProfileLink={false} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Card>
          <CardHeader><CardTitle>Account</CardTitle></CardHeader>
          <CardContent>
            <dl className="divide-y divide-border">
              {facts.map(([label, value]) => (
                <div key={label} className="grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)] sm:gap-4">
                  <dt className="text-[13px] text-fg-subtle">{label}</dt>
                  <dd className="text-sm">{value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Building2 className="size-4 text-fg-subtle" /> Workspaces · {user.memberships.length}</CardTitle></CardHeader>
            <CardContent>
              {user.memberships.length ? (
                <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                  {user.memberships.map((m) => (
                    <li key={m.workspaceId}>
                      <Link href={`/admin/workspaces/${m.workspaceId}`} className="flex items-center gap-3 bg-white/[0.015] px-4 py-3 transition-colors hover:bg-white/[0.04]">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{m.workspace}</p>
                          <p className="text-xs text-fg-muted">{m.members} member{m.members === 1 ? "" : "s"} · joined {ago(m.joinedAt)}</p>
                        </div>
                        <Badge tone={ROLE_TONE[m.role as keyof typeof ROLE_TONE] ?? "neutral"} className="capitalize">{m.role}</Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-fg-muted">Not in any workspace. They signed up but haven&apos;t created or joined one.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><MonitorSmartphone className="size-4 text-fg-subtle" /> Devices &amp; sign-ins</CardTitle></CardHeader>
            <CardContent>
              {user.sessions.length ? (
                <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                  {user.sessions.map((s) => (
                    <li key={s.id} className="flex flex-col gap-1 bg-white/[0.015] px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
                      <div className="min-w-0 flex-1 text-sm">
                        <DeviceLabel userAgent={s.userAgent} />
                        <p className="mt-0.5 text-xs text-fg-muted">
                          <span className={s.ipAddress && describeIp(s.ipAddress) === s.ipAddress ? "font-mono break-all" : undefined}>{describeIp(s.ipAddress)}</span> · signed in {ago(s.createdAt)} · last seen {ago(s.lastSeenAt)}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {s.impersonatedBy && <Badge tone="primary">Super admin</Badge>}
                        <Badge tone={s.active ? "success" : "neutral"} dot>{s.active ? "Active" : "Expired"}</Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-fg-muted">No sign-ins recorded.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </Page>
  );
}
