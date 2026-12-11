import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getHandbook } from "@riavelon/core/repos/handbook";
import { getEmployee, getSetting } from "@riavelon/core/settings";
import { RiavelonOrb } from "@/components/riavelon/orb";
import { Interview } from "@/components/onboarding/interview";
import { STEP_COOKIE } from "@/components/onboarding/steps";
import { toDraft } from "@/features/handbook/schema";
import { canManage, requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Meet Riavelon" };

export default async function OnboardingPage() {
  const { workspace, role, user } = await requireWorkspace();
  const [handbook, employee, onboarding, jar] = await Promise.all([getHandbook(workspace.id), getEmployee(workspace.id), getSetting(workspace.id, "onboarding"), cookies()]);

  if (!canManage(role)) {
    return (
      <main className="grid min-h-dvh grid-cols-1 place-items-center p-4 sm:p-6">
        <div className="glass-strong max-w-md rounded-3xl p-8 text-center">
          <RiavelonOrb size={64} state="thinking" hue={employee.hue} className="mx-auto mb-6" />
          <h1 className="text-xl font-semibold tracking-tight">{employee.name} is still being onboarded</h1>
          <p className="mt-2 text-sm text-fg-muted">An owner or admin of {workspace.name} needs to finish the onboarding interview first. Check back soon, {user.name.split(" ")[0]}.</p>
        </div>
      </main>
    );
  }

  const saved = Number(jar.get(STEP_COOKIE)?.value ?? 0);
  return (
    <Interview
      workspaceName={workspace.name}
      firstName={user.name.split(" ")[0] ?? ""}
      initialDraft={toDraft(handbook)}
      initialEmployee={employee}
      initialStep={handbook.onboardedAt ? "meet" : Number.isFinite(saved) ? Math.max(0, Math.min(5, saved)) : 0}
      notes={{ summary: handbook.summary, starters: onboarding.starters, reviewed: Boolean(handbook.summary) }}
    />
  );
}
