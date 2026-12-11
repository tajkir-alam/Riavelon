import type { Metadata } from "next";
import { CreateWorkspaceForm } from "@/components/onboarding/create-workspace-form";
import { RiavelonOrb } from "@/components/riavelon/orb";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Create your workspace" };

export default async function CreateWorkspacePage() {
  const session = await requireSession();
  return (
    <main className="grid min-h-dvh grid-cols-1 place-items-center p-4 sm:p-6">
      <div className="w-full max-w-md">
        <RiavelonOrb size={72} state="working" className="mx-auto mb-8" />
        <div className="glass-strong rounded-3xl p-6 sm:p-8">
          <p className="label-mono mb-2">Step 2 · Your workspace</p>
          <h1 className="text-2xl font-semibold tracking-tight">Where will Riavelon work, {session.user.name.split(" ")[0]}?</h1>
          <p className="mt-2 mb-6 text-sm text-fg-muted">A workspace is one business or brand. You can invite teammates and add more brands later.</p>
          <CreateWorkspaceForm />
        </div>
      </div>
    </main>
  );
}
