import { ImpersonationBanner } from "@/components/shell/impersonation-banner";
import { getSession, impersonatorOf } from "@/server/session";

export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  return (
    <>
      {session && impersonatorOf(session) && <ImpersonationBanner user={{ id: session.user.id, name: session.user.name, email: session.user.email }} />}
      {children}
    </>
  );
}
