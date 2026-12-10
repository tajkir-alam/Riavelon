"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui";
import { authClient } from "@/lib/auth-client";
import { FormError } from "./auth-card";

export function AcceptInvite({ invitationId, workspaceId, signedInAs, invitedEmail }: { invitationId: string; workspaceId: string; signedInAs: string; invitedEmail: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mismatch = signedInAs.toLowerCase() !== invitedEmail.toLowerCase();

  async function accept() {
    setPending(true);
    const { error } = await authClient.organization.acceptInvitation({ invitationId });
    if (error) {
      setPending(false);
      return setError(error.message ?? "Could not accept the invitation.");
    }
    await authClient.organization.setActive({ organizationId: workspaceId });
    router.replace("/");
    router.refresh();
  }

  return (
    <div className="mt-6 flex flex-col gap-3">
      {mismatch && <FormError message={`This invite was sent to ${invitedEmail}, but you're signed in as ${signedInAs}.`} />}
      <FormError message={error} />
      <Button variant="primary" onClick={accept} loading={pending} disabled={mismatch}>Accept &amp; open workspace</Button>
    </div>
  );
}
