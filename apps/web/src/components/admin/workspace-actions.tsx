"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertTriangle, Building2, LogIn, MoreHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button, Field, Input } from "@/components/ui";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { deleteWorkspaceAsAdmin } from "@/features/admin/actions";
import { useSignInAs } from "./user-actions";

type Owner = { id: string; name: string; role?: string } | null;

export function WorkspaceActions({ workspace, owner, selfId, showDetailsLink = true }: { workspace: { id: string; name: string }; owner: Owner; selfId: string; showDetailsLink?: boolean }) {
  const router = useRouter();
  const signInAs = useSignInAs();
  const [deleting, setDeleting] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const canEnter = owner && owner.id !== selfId && owner.role !== "superadmin";

  const remove = async () => {
    setBusy(true);
    const result = await deleteWorkspaceAsAdmin({ workspaceId: workspace.id, confirm });
    setBusy(false);
    if (!result.ok) return toast.error(result.error);
    toast.success(`${workspace.name} was deleted.`);
    setDeleting(false);
    router.replace("/admin/workspaces");
    router.refresh();
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="icon-sm" variant="ghost" aria-label={`Manage ${workspace.name}`}><MoreHorizontal /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {showDetailsLink && (
            <DropdownMenuItem asChild>
              <Link href={`/admin/workspaces/${workspace.id}`}><Building2 /> View details</Link>
            </DropdownMenuItem>
          )}
          {canEnter && <DropdownMenuItem onSelect={() => signInAs(owner)}><LogIn /> Open as {owner.name.split(" ")[0]} (owner)</DropdownMenuItem>}
          <DropdownMenuSeparator />
          <DropdownMenuItem destructive onSelect={() => setDeleting(true)}><Trash2 /> Delete workspace…</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={deleting} onOpenChange={(o) => { setDeleting(o); if (!o) setConfirm(""); }}>
        <DialogContent size="sm">
          <DialogHeader icon={<AlertTriangle className="size-5 text-danger" />} title={`Delete ${workspace.name}?`} description="Removes the handbook, assignments, posts, designs, videos and history for every member. Member accounts stay. This can't be undone." />
          <Field label={<>Type <span className="font-mono break-all text-danger">{workspace.name}</span> to confirm</>}>
            <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoFocus />
          </Field>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleting(false)}>Keep it</Button>
            <Button variant="danger" onClick={remove} loading={busy} disabled={confirm.trim() !== workspace.name}>Delete forever</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** "Sign in as" for member lists (xs) and page headers (md). */
export function SignInAsButton({ user, size = "xs", label = "Sign in as" }: { user: { id: string; name: string }; size?: "xs" | "md"; label?: string }) {
  const signInAs = useSignInAs();
  const [busy, setBusy] = useState(false);
  return (
    <Button size={size} variant="secondary" loading={busy} onClick={async () => { setBusy(true); await signInAs(user); setBusy(false); }}>
      {!busy && <LogIn />} {label}
    </Button>
  );
}
