import type { Metadata } from "next";
import Link from "next/link";
import { eq } from "@riavelon/core/db/orm";
import { db, schema } from "@riavelon/core/db";
import { AcceptInvite } from "@/components/auth/accept-invite";
import { RiavelonOrb } from "@/components/riavelon/orb";
import { Button } from "@/components/ui";
import { getSession } from "@/server/session";

export const metadata: Metadata = { title: "Join workspace" };

export default async function InvitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const invitation = await db.query.invitation.findFirst({ where: eq(schema.invitation.id, id) });
  const workspace = invitation ? await db.query.organization.findFirst({ where: eq(schema.organization.id, invitation.organizationId) }) : null;
  const session = await getSession();
  const valid = invitation && workspace && invitation.status === "pending" && invitation.expiresAt > new Date();

  return (
    <main className="grid min-h-dvh grid-cols-1 place-items-center p-4 sm:p-6">
      <div className="glass-strong w-full max-w-md rounded-3xl p-8 text-center">
        <RiavelonOrb size={64} className="mx-auto mb-6" />
        {!valid ? (
          <>
            <h1 className="text-2xl font-semibold tracking-tight">This invitation isn&apos;t valid</h1>
            <p className="mt-2 text-sm text-fg-muted">It may have expired or already been used. Ask your teammate to send a new one.</p>
            <Button asChild className="mt-6"><Link href="/">Go to Riavelon</Link></Button>
          </>
        ) : (
          <>
            <p className="label-mono mb-2">Invitation</p>
            <h1 className="text-2xl font-semibold tracking-tight">Join {workspace.name}</h1>
            <p className="mt-2 text-sm text-fg-muted">
              You&apos;ve been invited as <strong className="text-fg">{invitation.role ?? "member"}</strong> to manage Riavelon together.
            </p>
            {session ? (
              <AcceptInvite invitationId={invitation.id} workspaceId={workspace.id} signedInAs={session.user.email} invitedEmail={invitation.email} />
            ) : (
              <div className="mt-6 flex flex-col gap-2">
                <Button variant="primary" asChild><Link href={`/signup?next=/invite/${id}&email=${encodeURIComponent(invitation.email)}`}>Create account &amp; join</Link></Button>
                <Button variant="ghost" asChild><Link href={`/login?next=/invite/${id}`}>I already have an account</Link></Button>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
