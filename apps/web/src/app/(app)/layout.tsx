import { redirect } from "next/navigation";
import { getHandbook } from "@riavelon/core/repos/handbook";
import { getEmployee } from "@riavelon/core/settings";
import { CommandPalette } from "@/components/shell/command-palette";
import { ShellProvider } from "@/components/shell/shell-context";
import { ImpersonationBanner } from "@/components/shell/impersonation-banner";
import { Sidebar } from "@/components/shell/sidebar";
import { MobileNav, Topbar } from "@/components/shell/topbar";
import { AssignWorkDialog } from "@/components/assignments/assign-work-dialog";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getShellCounts, getToolsStatus, listUserWorkspaces } from "@/features/shell/queries";
import { getSession, impersonatorOf, isSuperAdmin, requireWorkspace } from "@/server/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, workspace, role } = await requireWorkspace();
  const handbook = await getHandbook(workspace.id);
  if (!handbook.onboardedAt) redirect("/onboarding");

  const session = await getSession();
  const impersonating = Boolean(impersonatorOf(session));
  const [employee, tools, shell, workspaces] = await Promise.all([
    getEmployee(workspace.id),
    getToolsStatus(workspace.id),
    getShellCounts(workspace.id),
    listUserWorkspaces(user.id),
  ]);

  return (
    <ShellProvider value={{ user, workspace, workspaces, role, employee, tools, ...shell, superAdmin: isSuperAdmin(session), impersonating }}>
      <TooltipProvider>
        {impersonating && <ImpersonationBanner user={user} />}
        <div className="flex min-h-dvh">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col">
            <Topbar />
            <main className="flex-1">{children}</main>
          </div>
        </div>
        <MobileNav />
        <CommandPalette />
        <AssignWorkDialog defaultPlatforms={handbook.platforms} />
      </TooltipProvider>
    </ShellProvider>
  );
}
