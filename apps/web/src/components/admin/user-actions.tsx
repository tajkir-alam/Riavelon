"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertTriangle, Ban, BadgeCheck, KeyRound, LogIn, LogOut, MoreHorizontal, ShieldCheck, ShieldOff, Trash2, UserRound, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button, Field, Input, PasswordInput } from "@/components/ui";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select } from "@/components/ui/select";
import { deleteUser, markEmailVerified, restoreUser, setPlatformRole, setUserPassword, signInAsUser, signOutEverywhere, suspendUser } from "@/features/admin/actions";
import type { ActionResult } from "@/lib/result";

export type ManagedUser = { id: string; name: string; email: string; role: string; banned: boolean; emailVerified: boolean };

type DialogKind = "suspend" | "password" | "delete" | null;

const SUSPEND_FOR = [
  { value: "0", label: "Until I restore it" },
  { value: "1", label: "1 day" },
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
];

export function useSignInAs() {
  const router = useRouter();
  return async (user: { id: string; name: string }) => {
    const result = await signInAsUser({ userId: user.id });
    if (!result.ok) return toast.error(result.error);
    toast.success(`You're now signed in as ${user.name}.`);
    router.replace("/");
    router.refresh();
  };
}

/** Every super admin action on one account. `trigger="button"` renders a labelled button for detail pages. */
export function UserActions({ user, self, trigger = "icon", showProfileLink = true }: { user: ManagedUser; self: boolean; trigger?: "icon" | "button"; showProfileLink?: boolean }) {
  const router = useRouter();
  const signInAs = useSignInAs();
  const [open, setOpen] = useState<DialogKind>(null);
  const superAdmin = user.role === "superadmin";
  const first = user.name.split(" ")[0] || user.name;

  const run = async (promise: Promise<ActionResult<unknown>>, success: string) => {
    const result = await promise;
    if (!result.ok) return toast.error(result.error);
    toast.success(success);
    router.refresh();
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {trigger === "icon" ? (
            <Button size="icon-sm" variant="ghost" aria-label={`Manage ${user.name}`}><MoreHorizontal /></Button>
          ) : (
            <Button variant="secondary"><MoreHorizontal /> Manage account</Button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {showProfileLink && (
            <DropdownMenuItem asChild>
              <Link href={`/admin/users/${user.id}`}><UserRound /> View details</Link>
            </DropdownMenuItem>
          )}
          {!self && !superAdmin && !user.banned && (
            <DropdownMenuItem onSelect={() => signInAs(user)}><LogIn /> Sign in as {first}</DropdownMenuItem>
          )}
          {!self && (
            <>
              <DropdownMenuSeparator />
              {superAdmin ? (
                <DropdownMenuItem onSelect={() => run(setPlatformRole({ userId: user.id, role: "user" }), `${user.name} is no longer a super admin.`)}><ShieldOff /> Remove super admin</DropdownMenuItem>
              ) : (
                <DropdownMenuItem onSelect={() => run(setPlatformRole({ userId: user.id, role: "superadmin" }), `${user.name} is now a super admin.`)}><ShieldCheck /> Make super admin</DropdownMenuItem>
              )}
            </>
          )}
          {!user.emailVerified && (
            <DropdownMenuItem onSelect={() => run(markEmailVerified({ userId: user.id }), "Email marked as verified.")}><BadgeCheck /> Mark email verified</DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => setOpen("password")}><KeyRound /> Set a new password…</DropdownMenuItem>
          {!self && (
            <>
              <DropdownMenuItem onSelect={() => run(signOutEverywhere({ userId: user.id }), `${user.name} was signed out on every device.`)}><LogOut /> Sign out of all devices</DropdownMenuItem>
              <DropdownMenuSeparator />
              {user.banned ? (
                <DropdownMenuItem onSelect={() => run(restoreUser({ userId: user.id }), `${user.name} can sign in again.`)}><Undo2 /> Restore access</DropdownMenuItem>
              ) : (
                <DropdownMenuItem destructive onSelect={() => setOpen("suspend")}><Ban /> Suspend account…</DropdownMenuItem>
              )}
              <DropdownMenuItem destructive onSelect={() => setOpen("delete")}><Trash2 /> Delete account…</DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <SuspendDialog user={user} open={open === "suspend"} onClose={() => setOpen(null)} onDone={() => router.refresh()} />
      <PasswordDialog user={user} open={open === "password"} onClose={() => setOpen(null)} />
      <DeleteDialog user={user} open={open === "delete"} onClose={() => setOpen(null)} />
    </>
  );
}

function SuspendDialog({ user, open, onClose, onDone }: { user: ManagedUser; open: boolean; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [days, setDays] = useState("0");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    const result = await suspendUser({ userId: user.id, reason, days: Number(days) });
    setBusy(false);
    if (!result.ok) return toast.error(result.error);
    toast.success(`${user.name} is suspended and was signed out everywhere.`);
    setReason("");
    onClose();
    onDone();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <DialogHeader icon={<Ban className="size-5 text-danger" />} title={`Suspend ${user.name}?`} description="They're signed out on every device and can't sign in until the suspension ends. Their workspaces keep running for other members." />
        <div className="flex flex-col gap-4">
          <Field label="How long">
            <Select value={days} onValueChange={setDays} options={SUSPEND_FOR} />
          </Field>
          <Field label="Reason" hint="Shown to them when they try to sign in. Optional.">
            <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="Payment overdue" />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="danger" onClick={submit} loading={busy}>Suspend</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PasswordDialog({ user, open, onClose }: { user: ManagedUser; open: boolean; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const result = await setUserPassword({ userId: user.id, password });
    setBusy(false);
    if (!result.ok) return toast.error(result.error);
    toast.success(`New password set for ${user.name}. Share it with them privately.`);
    setPassword("");
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { setPassword(""); onClose(); } }}>
      <DialogContent size="sm">
        <DialogHeader icon={<KeyRound className="size-5" />} title={`New password for ${user.name}`} description="Their current password stops working and they're signed out on every device." />
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field label="New password" hint="At least 8 characters.">
            <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={8} maxLength={128} required autoFocus />
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" loading={busy} disabled={password.length < 8}>Set password</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({ user, open, onClose }: { user: ManagedUser; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    const result = await deleteUser({ userId: user.id });
    setBusy(false);
    if (!result.ok) return toast.error(result.error);
    const n = result.data.workspacesDeleted;
    toast.success(`${user.name}'s account was deleted${n ? `, along with ${n} workspace${n > 1 ? "s" : ""} only they used` : ""}.`);
    onClose();
    router.replace("/admin/users");
    router.refresh();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { setConfirm(""); onClose(); } }}>
      <DialogContent size="sm">
        <DialogHeader
          icon={<AlertTriangle className="size-5 text-danger" />}
          title={`Delete ${user.name}?`}
          description="Removes the account and every workspace where they are the only member. Workspaces shared with other people stay. This can't be undone."
        />
        <Field label={<>Type <span className="font-mono break-all text-danger">{user.email}</span> to confirm</>}>
          <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoFocus />
        </Field>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Keep it</Button>
          <Button variant="danger" onClick={submit} loading={busy} disabled={confirm.trim().toLowerCase() !== user.email}>Delete forever</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
