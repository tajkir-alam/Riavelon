import type { Metadata } from "next";
import { TeamManager } from "@/components/settings/team-manager";
import { getTeam } from "@/features/settings/queries";
import { canManage, requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Team · Settings" };

export default async function TeamSettingsPage() {
  const { workspace, role, user } = await requireWorkspace();
  const team = await getTeam(workspace.id);
  return <TeamManager {...team} currentUserId={user.id} canEdit={canManage(role)} isOwner={role === "owner"} />;
}
