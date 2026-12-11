"use client";

/* eslint-disable @next/next/no-img-element */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertTriangle, LogOut, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button, Field, Input } from "@/components/ui";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/dialog";
import { deleteWorkspace } from "@/features/settings/actions";
import { authClient } from "@/lib/auth-client";
import { SettingsSection } from "./settings-section";

export function ProfileForm({ name: initialName, email, image: initialImage }: { name: string; email: string; image: string | null }) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [image, setImage] = useState(initialImage ?? "");
  const [saving, setSaving] = useState(false);
  const dirty = name.trim() !== initialName || image.trim() !== (initialImage ?? "");
  const validImage = !image.trim() || /^https:\/\/\S+$/i.test(image.trim());

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast.error("Your name can't be empty.");
    if (!validImage) return toast.error("Use an https:// image link.");
    setSaving(true);
    const { error } = await authClient.updateUser({ name: name.trim(), image: image.trim() || null });
    setSaving(false);
    if (error) return toast.error(error.message ?? "Could not update your profile.");
    toast.success("Profile updated.");
    router.refresh();
  };

  const initials = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <form onSubmit={save}>
      <SettingsSection
        title="Profile"
        description="How teammates see you in comments, reviews and the activity feed."
        footer={<Button type="submit" variant="primary" size="sm" loading={saving} disabled={!dirty}>Save profile</Button>}
      >
        <div className="flex items-start gap-5">
          {image.trim() && validImage ? (
            <img src={image.trim()} alt="" className="size-16 rounded-2xl object-cover ring-1 ring-white/10" />
          ) : (
            <span className="grid size-16 place-items-center rounded-2xl bg-aurora text-lg font-semibold text-white">{initials || "?"}</span>
          )}
          <div className="grid flex-1 gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Name">
                <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
              </Field>
              <Field label="Email" hint="Contact an owner to change your sign-in email.">
                <Input value={email} disabled />
              </Field>
            </div>
            <Field label="Avatar image link" hint="Optional. An https:// link to a square image." error={validImage ? undefined : "Use an https:// link"}>
              <Input value={image} onChange={(e) => setImage(e.target.value)} placeholder="https://…" inputMode="url" />
            </Field>
          </div>
        </div>
      </SettingsSection>
    </form>
  );
}

export function PasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const mismatch = confirm.length > 0 && next !== confirm;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next.length < 8) return toast.error("Use at least 8 characters.");
    if (mismatch) return toast.error("The new passwords don't match.");
    setSaving(true);
    const { error } = await authClient.changePassword({ currentPassword: current, newPassword: next, revokeOtherSessions: true });
    setSaving(false);
    if (error) return toast.error(error.message ?? "Could not change the password.");
    setCurrent("");
    setNext("");
    setConfirm("");
    toast.success("Password changed. Other devices were signed out.");
  };

  return (
    <form onSubmit={save}>
      <SettingsSection
        title="Password"
        description="Changing it signs you out everywhere else."
        footer={<Button type="submit" variant="primary" size="sm" loading={saving} disabled={!current || !next || !confirm}>Change password</Button>}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Current password">
            <Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </Field>
          <Field label="New password" hint="At least 8 characters.">
            <Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} minLength={8} maxLength={128} />
          </Field>
          <Field label="Confirm new password" error={mismatch ? "Doesn't match" : undefined}>
            <Input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
        </div>
      </SettingsSection>
    </form>
  );
}

export function SessionsCard() {
  const [busy, setBusy] = useState(false);
  const revoke = async () => {
    setBusy(true);
    const { error } = await authClient.revokeOtherSessions();
    setBusy(false);
    if (error) return toast.error(error.message ?? "Could not sign out other sessions.");
    toast.success("Signed out of every other device.");
  };
  return (
    <SettingsSection title="Sessions" description="Lost a laptop or used a shared computer? End every session except this one.">
      <Button variant="secondary" onClick={revoke} loading={busy}>{!busy && <LogOut />} Sign out of other devices</Button>
    </SettingsSection>
  );
}

export function DeleteWorkspace({ workspaceName }: { workspaceName: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    const result = await deleteWorkspace({ confirm });
    setBusy(false);
    if (!result.ok) return toast.error(result.error);
    toast.success(`${workspaceName} was deleted.`);
    router.replace("/");
    router.refresh();
  };

  return (
    <SettingsSection title="Delete workspace" tone="danger" description="Permanently deletes the handbook, assignments, posts, designs, videos, assets and history of this workspace. This can't be undone.">
      <Button variant="danger" onClick={() => setOpen(true)}><Trash2 /> Delete {workspaceName}</Button>
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setConfirm(""); }}>
        <DialogContent size="sm">
          <DialogHeader icon={<AlertTriangle className="size-5 text-danger" />} title={`Delete ${workspaceName}?`} description="Everything in this workspace is removed for every member. Scheduled posts will not be published." />
          <Field label={<>Type <span className="font-mono text-danger">{workspaceName}</span> to confirm</>}>
            <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoFocus />
          </Field>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Keep it</Button>
            <Button variant="danger" onClick={remove} loading={busy} disabled={confirm.trim() !== workspaceName}>Delete forever</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SettingsSection>
  );
}
