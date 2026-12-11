import { Page, PageHeader } from "@/components/ui";
import { ListToolbar, pageParam, Pagination } from "@/components/admin/list-toolbar";
import { UserTable } from "@/components/admin/rows";
import { ADMIN_PAGE_SIZE, getPlatformStats, listUsers, type UserFilter } from "@/features/admin/queries";
import { requireSuperAdmin } from "@/server/session";

export const metadata = { title: "Users" };

const FILTERS: UserFilter[] = ["all", "superadmin", "suspended"];

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ q?: string; filter?: string; page?: string }> }) {
  const session = await requireSuperAdmin();
  const params = await searchParams;
  const q = params.q?.slice(0, 100) ?? "";
  const filter = FILTERS.includes(params.filter as UserFilter) ? (params.filter as UserFilter) : "all";
  const page = pageParam(params.page);
  const [{ users, total }, stats] = await Promise.all([listUsers({ q, filter, page }), getPlatformStats()]);

  return (
    <Page>
      <PageHeader eyebrow="Super admin" title="Users" description="Every account on this Riavelon server: when they joined, where they last signed in from, and which workspaces they belong to." />
      <ListToolbar
        path="/admin/users"
        q={q}
        placeholder="Search by name or email"
        filter={filter}
        filters={[
          { value: "all", label: "Everyone", count: stats.users },
          { value: "superadmin", label: "Super admins", count: stats.superAdmins },
          { value: "suspended", label: "Suspended", count: stats.suspended },
        ]}
      />
      <UserTable users={users} selfId={session.user.id} empty={q ? `No accounts match "${q}".` : "No accounts here yet."} />
      <Pagination path="/admin/users" page={page} pageSize={ADMIN_PAGE_SIZE} total={total} params={{ q: q || undefined, filter: filter === "all" ? undefined : filter }} />
    </Page>
  );
}
