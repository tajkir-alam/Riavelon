import { Page, PageHeader } from "@/components/ui";
import { ListToolbar, pageParam, Pagination } from "@/components/admin/list-toolbar";
import { WorkspaceTable } from "@/components/admin/rows";
import { ADMIN_PAGE_SIZE, listWorkspaces } from "@/features/admin/queries";
import { requireSuperAdmin } from "@/server/session";

export const metadata = { title: "Workspaces" };

export default async function AdminWorkspacesPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const session = await requireSuperAdmin();
  const params = await searchParams;
  const q = params.q?.slice(0, 100) ?? "";
  const page = pageParam(params.page);
  const { workspaces, total } = await listWorkspaces({ q, page });

  return (
    <Page>
      <PageHeader eyebrow="Super admin" title="Workspaces" description="Every business on this server. Open one as its owner to see and change anything inside it." />
      <ListToolbar path="/admin/workspaces" q={q} placeholder="Search workspaces" />
      <WorkspaceTable workspaces={workspaces} selfId={session.user.id} empty={q ? `No workspaces match "${q}".` : "No workspaces yet."} />
      <Pagination path="/admin/workspaces" page={page} pageSize={ADMIN_PAGE_SIZE} total={total} params={{ q: q || undefined }} />
    </Page>
  );
}
