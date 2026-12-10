"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui";
import { markRead } from "@/features/inbox/actions";

export function MarkReadOnView({ id, unread }: { id: string; unread: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!unread) return;
    void markRead({ id }).then(() => router.refresh());
  }, [id, unread, router]);
  return null;
}

export function MarkAllRead({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={disabled}
      loading={pending}
      onClick={() =>
        start(async () => {
          const result = await markRead({});
          if (!result.ok) return void toast.error(result.error);
          router.refresh();
        })
      }
    >
      <CheckCheck />
      Mark all read
    </Button>
  );
}
