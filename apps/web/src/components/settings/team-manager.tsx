"use client";

/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { Copy, Crown, Mail, MoreHorizontal, Send, UserMinus, X } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Input } from "@/components/ui";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select } from "@/components/ui/select";
import { cancelInvite, changeMemberRole, inviteMember, removeMember } from "@/features/settings/actions";
import type { PendingInvite, TeamMember } from "@/features/settings/queries";
import { ReadOnlyNotice, SettingsSection } from "./settings-section";

const ROLE_INFO: Record<string, { label: string; tone: "primary" | "accent" | "neutral" }> = {
  owner: { label: "Owner", tone: "primary" },
  admin: { label: "Admin", tone: "accent" },
  member: { label: "Member", tone: "neutral" },
};

const ROLE_OPTIONS = [
  { value: "member", label: "Member: assigns & reviews work" },
  { value: "admin", label: "Admin: also manages settings & team" },
];

function Avatar({ name, image }: { name: string; image: string | null }) {
  if (image) return <img src={image} alt="" className="size-9 rounded-full object-cover ring-1 ring-white/10" />;
  const initials = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  return <span className="grid size-9 place-items-center rounded-full bg-aurora-soft text-xs font-semibold ring-1 ring-white/10">{initials || "?"}</span>;
}

export function TeamManager({ members, invites, currentUserId, canEdit, isOwner }: { members: TeamMember[]; invites: PendingInvite[]; currentUserId: string; canEdit: boolean; isOwner: boolean }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("member");
  const [sending, setSending] = useState(false);

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    const result = await inviteMember({ email, role: role as "member" | "admin" });
    setSending(false);
    if (!result.ok) return toast.error(result.error);
    toast.success(`Invitation sent to ${email}.`);
    setEmail("");
  };

  const run = async (promise: Promise<{ ok: boolean; error?: string }>, success: string) => {
    const result = await promise;
    if (!result.ok) toast.error(result.error ?? "Something went wrong.");
    else toast.success(success);
  };

  const copyLink = async (id: string) => {
    await navigator.clipboard.writeText(`${window.location.origin}/invite/${id}`);
    toast.success("Invite link copied.");
  };

  return (
    <div className="flex flex-col gap-6">
      {!canEdit && <ReadOnlyNotice>Only owners and admins can invite or manage teammates.</ReadOnlyNotice>}

      {canEdit && (
        <SettingsSection title="Invite a teammate" description="Teammates can assign work, answer questions and review hand-ins. Invitations expire after 7 days.">
          <form onSubmit={invite} className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Mail className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle" />
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="teammate@company.com" className="pl-9" />
            </div>
            <Select value={role} onValueChange={setRole} options={ROLE_OPTIONS} className="sm:w-64" />
            <Button type="submit" variant="primary" loading={sending}>{!sending && <Send />} Invite</Button>
          </form>
        </SettingsSection>
      )}

      <SettingsSection title="Members" description={`${members.length} ${members.length === 1 ? "person" : "people"} in this workspace.`}>
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
          {members.map((m) => {
            const info = ROLE_INFO[m.role] ?? ROLE_INFO.member;
            const self = m.userId === currentUserId;
            const manageable = canEdit && !self && m.role !== "owner";
            return (
              <li key={m.id} className="flex items-center gap-3 bg-white/[0.015] px-4 py-3">
                <Avatar name={m.name} image={m.image} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <span className="truncate">{m.name}</span>
                    {self && <span className="text-xs text-fg-subtle">(you)</span>}
                  </div>
                  <div className="truncate text-xs text-fg-muted">{m.email}</div>
                </div>
                <Badge tone={info.tone}>{m.role === "owner" && <Crown />}{info.label}</Badge>
                {manageable ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="icon-sm" variant="ghost" aria-label={`Manage ${m.name}`}><MoreHorizontal /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {m.role !== "admin" && <DropdownMenuItem onSelect={() => run(changeMemberRole({ memberId: m.id, role: "admin" }), `${m.name} is now an admin.`)}>Make admin</DropdownMenuItem>}
                      {m.role !== "member" && <DropdownMenuItem onSelect={() => run(changeMemberRole({ memberId: m.id, role: "member" }), `${m.name} is now a member.`)}>Make member</DropdownMenuItem>}
                      {(isOwner || m.role === "member") && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem destructive onSelect={() => run(removeMember({ memberId: m.id }), `${m.name} was removed.`)}>
                            <UserMinus /> Remove from workspace
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <span className="size-7" />
                )}
              </li>
            );
          })}
        </ul>
      </SettingsSection>

      {invites.length > 0 && (
        <SettingsSection title="Pending invitations" description="Share the link directly if the email doesn't arrive.">
          <ul className="flex flex-col gap-2">
            {invites.map((inv) => (
              <li key={inv.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-border-strong px-4 py-3">
                <Mail className="size-4 text-fg-subtle" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{inv.email}</div>
                  <div className="text-xs text-fg-subtle">
                    {ROLE_INFO[inv.role]?.label ?? "Member"} · invited by {inv.invitedBy} · expires {new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" }).format(new Date(inv.expiresAt))}
                  </div>
                </div>
                <Button size="xs" variant="ghost" onClick={() => copyLink(inv.id)}><Copy /> Copy link</Button>
                {canEdit && <Button size="xs" variant="ghost" onClick={() => run(cancelInvite({ invitationId: inv.id }), "Invitation cancelled.")}><X /> Cancel</Button>}
              </li>
            ))}
          </ul>
        </SettingsSection>
      )}
    </div>
  );
}
