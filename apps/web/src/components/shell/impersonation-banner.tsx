"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ShieldCheck, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui";
import { authClient } from "@/lib/auth-client";

export function useReturnToAdmin() {
  const router = useRouter();
  return async (userId?: string) => {
    const { error } = await authClient.admin.stopImpersonating();
    if (error) return toast.error("Could not switch back. Sign out and sign in again.");
    router.replace(userId ? `/admin/users/${userId}` : "/admin/users");
    router.refresh();
  };
}

/** Always visible while a super admin is signed in as another user. */
export function ImpersonationBanner({ user }: { user: { id: string; name: string; email: string } }) {
  const back = useReturnToAdmin();
  const [busy, setBusy] = useState(false);
  return (
    <div role="status" className="relative z-40 border-b border-primary/30 bg-[linear-gradient(90deg,rgb(139_124_255/0.22),rgb(236_72_153/0.16))] backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 text-[13px] sm:px-6 lg:px-8">
        <ShieldCheck className="size-4 shrink-0 text-[#b9b0ff]" />
        <p className="min-w-0 flex-1">
          Super admin view: you&apos;re signed in as <strong className="font-semibold">{user.name}</strong>
          <span className="hidden text-fg-muted sm:inline"> ({user.email})</span>. Everything you do happens as them.
        </p>
        <Button size="xs" variant="secondary" loading={busy} onClick={async () => { setBusy(true); await back(user.id); setBusy(false); }}>
          {!busy && <Undo2 />} Back to super admin
        </Button>
      </div>
    </div>
  );
}
