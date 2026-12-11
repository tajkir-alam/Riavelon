import type { Metadata } from "next";
import { eq } from "@riavelon/core/db/orm";
import { db, schema } from "@riavelon/core/db";
import { AdminShell } from "@/components/admin/admin-shell";
import { TooltipProvider } from "@/components/ui/tooltip";
import { requireSuperAdmin } from "@/server/session";

export const metadata: Metadata = { title: { default: "Super admin", template: "%s · Super admin" }, robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireSuperAdmin();
  const membership = await db.query.member.findFirst({ where: eq(schema.member.userId, user.id), columns: { id: true } });
  return (
    <TooltipProvider>
      <AdminShell user={{ name: user.name, email: user.email }} hasWorkspace={Boolean(membership)}>
        {children}
      </AdminShell>
    </TooltipProvider>
  );
}
