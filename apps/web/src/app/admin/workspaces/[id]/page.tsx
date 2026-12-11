import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Crown } from "lucide-react";
import { Badge, Card, CardContent, CardHeader, CardTitle, Page } from "@/components/ui";
import { Initials } from "@/components/admin/initials";
import { ago } from "@/components/admin/rows";
import { SignInAsButton, WorkspaceActions } from "@/components/admin/workspace-actions";
import { getWorkspaceDetail } from "@/features/admin/queries";
import { requireSuperAdmin } from "@/server/session";

export const metadata = { title: "Workspace" };

const ROLE_TONE = { owner: "primary", admin: "accent", member: "neutral" } as const;

export default async function AdminWorkspacePage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSuperAdmin();
  const ws = await getWorkspaceDetail((await params).id);
  if (!ws) notFound();
  const owner = ws.members.find((m) => m.role === "owner");

  return (
    <Page>
      <Link href="/admin/workspaces" className="mb-5 inline-flex items-center gap-1.5 text-[13px] text-fg-muted hover:text-fg">
        <ArrowLeft className="size-4" /> All workspaces
      </Link>

      <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="label-mono mb-2">Workspace</p>
          <h1 className="text-2xl font-semibold tracking-tight wrap-break-word sm:text-[28px]">{ws.name}</h1>
          <p className="mt-1 text-sm text-fg-muted">
            <span className="font-mono">{ws.slug}</span> · created {ago(ws.createdAt)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {owner && owner.userId !== session.user.id && owner.platformRole !== "superadmin" && !owner.banned && <SignInAsButton user={{ id: owner.userId, name: owner.name }} size="md" label="Open as owner" />}
          <WorkspaceActions workspace={ws} owner={owner ? { id: owner.userId, name: owner.name, role: owner.platformRole } : null} selfId={session.user.id} showDetailsLink={false} />
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle>Members · {ws.members.length}</CardTitle></CardHeader>
        <CardContent>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
            {ws.members.map((m) => (
              <li key={m.userId} className="flex flex-wrap items-center gap-3 bg-white/[0.015] px-4 py-3">
                <Link href={`/admin/users/${m.userId}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <Initials name={m.name} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{m.name}</span>
                    <span className="block truncate text-xs text-fg-muted">{m.email} · joined {ago(m.joinedAt)}</span>
                  </span>
                </Link>
                <div className="flex items-center gap-2">
                  {m.banned && <Badge tone="danger">Suspended</Badge>}
                  <Badge tone={ROLE_TONE[m.role as keyof typeof ROLE_TONE] ?? "neutral"} className="capitalize">{m.role === "owner" && <Crown />}{m.role}</Badge>
                  {m.userId !== session.user.id && m.platformRole !== "superadmin" && !m.banned && <SignInAsButton user={{ id: m.userId, name: m.name }} />}
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </Page>
  );
}
