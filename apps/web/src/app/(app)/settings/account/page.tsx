import type { Metadata } from "next";
import { DeleteWorkspace, PasswordForm, ProfileForm, SessionsCard } from "@/components/settings/account-forms";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Account · Settings" };

export default async function AccountSettingsPage() {
  const { user, workspace, role } = await requireWorkspace();
  return (
    <div className="flex flex-col gap-6">
      <ProfileForm name={user.name} email={user.email} image={user.image} />
      <PasswordForm />
      <SessionsCard />
      {role === "owner" && <DeleteWorkspace workspaceName={workspace.name} />}
    </div>
  );
}
