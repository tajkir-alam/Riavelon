"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { Activity, MoreHorizontal, Plus, RefreshCw, Trash2, Unplug } from "lucide-react";
import { toast } from "sonner";
import { PLATFORMS } from "@riavelon/core/domain";
import { ADAPTER_IDS, ADAPTERS_INFO, type AdapterId } from "@riavelon/core/publishing";
import { Badge, Button, EmptyState } from "@/components/ui";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { disconnectChannel, testChannelAction } from "@/features/channels/actions";
import type { ChannelDTO } from "@/features/channels/dto";
import { cn } from "@/lib/utils";
import { AdapterIcon, ConnectDialog } from "./connect-dialog";

export function ChannelsManager({ initial, canManage }: { initial: ChannelDTO[]; canManage: boolean }) {
  const router = useRouter();
  const [channels, setChannels] = useState(initial);
  const [dialog, setDialog] = useState<{ adapter: AdapterId; replace?: ChannelDTO } | null>(null);

  const upsert = (channel: ChannelDTO) => {
    setChannels((list) => (list.some((c) => c.id === channel.id) ? list.map((c) => (c.id === channel.id ? channel : c)) : [channel, ...list]));
    router.refresh();
  };

  return (
    <div className="space-y-8">
      <section>
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-semibold tracking-tight">Connected channels</h2>
            <p className="mt-0.5 text-[13px] text-fg-muted">Approved posts go out through these accounts at their scheduled time.</p>
          </div>
        </div>
        {channels.length === 0 ? (
          <EmptyState icon={<Unplug />} title="No channels yet" description="Connect at least one account so Riavelon can publish what you approve. Everything else keeps working without one." />
        ) : (
          <div className="glass divide-y divide-border overflow-hidden rounded-[var(--radius-lg)]">
            {channels.map((c) => (
              <ChannelRow key={c.id} channel={c} canManage={canManage} onReconnect={() => setDialog({ adapter: c.adapter, replace: c })} onRemoved={() => setChannels((list) => list.filter((x) => x.id !== c.id))} onTested={(patch) => setChannels((list) => list.map((x) => (x.id === c.id ? { ...x, ...patch } : x)))} />
            ))}
          </div>
        )}
      </section>

      {canManage && (
        <section>
          <h2 className="text-[17px] font-semibold tracking-tight">Add a channel</h2>
          <p className="mt-0.5 mb-4 text-[13px] text-fg-muted">Riavelon uses each platform&apos;s official API with your own keys. Platforms without an open API can go through a webhook or a manual hand-off.</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {ADAPTER_IDS.map((id) => {
              const info = ADAPTERS_INFO[id];
              const count = channels.filter((c) => c.adapter === id).length;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDialog({ adapter: id })}
                  className="glass group flex items-start gap-3 rounded-[var(--radius-lg)] p-4 text-left transition-all hover:-translate-y-0.5 hover:border-border-strong"
                >
                  <AdapterIcon adapter={id} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-[14px] font-semibold">
                      {info.label}
                      {count > 0 && <Badge tone="success">{count} connected</Badge>}
                    </span>
                    <span className="mt-1 block text-[12.5px] leading-relaxed text-fg-muted">{info.description}</span>
                  </span>
                  <Plus className="mt-1 size-4 shrink-0 text-fg-subtle transition-colors group-hover:text-fg" />
                </button>
              );
            })}
          </div>
        </section>
      )}

      <ConnectDialog adapter={dialog?.adapter ?? null} replace={dialog?.replace} open={!!dialog} onOpenChange={(open) => !open && setDialog(null)} onConnected={upsert} />
    </div>
  );
}

function ChannelRow({ channel, canManage, onReconnect, onRemoved, onTested }: { channel: ChannelDTO; canManage: boolean; onReconnect: () => void; onRemoved: () => void; onTested: (patch: Partial<ChannelDTO>) => void }) {
  const [pending, startTransition] = useTransition();
  const info = ADAPTERS_INFO[channel.adapter];
  const healthy = channel.status === "connected";

  const test = () =>
    startTransition(async () => {
      const res = await testChannelAction({ id: channel.id });
      if (!res.ok) return void toast.error(res.error);
      if (res.data.ok) {
        onTested({ status: "connected", lastError: null, handle: res.data.handle });
        toast.success(`${channel.name} is working`);
      } else {
        onTested({ status: "error", lastError: res.data.error });
        toast.error(res.data.error);
      }
    });

  const remove = () =>
    startTransition(async () => {
      if (!window.confirm(`Disconnect ${channel.name}? Scheduled posts for ${PLATFORMS[channel.platform].label} will fail until you connect another account.`)) return;
      const res = await disconnectChannel({ id: channel.id });
      if (!res.ok) return void toast.error(res.error);
      toast.success(`${channel.name} disconnected`);
      onRemoved();
    });

  return (
    <div className={cn("flex flex-wrap items-center gap-4 px-4 py-3.5", pending && "opacity-60")}>
      <div className="relative">
        <AdapterIcon adapter={channel.adapter} size={38} />
        <span className={cn("absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-bg", healthy ? "bg-success" : "bg-danger")} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-[14px] font-semibold">
          {channel.name}
          {!info.platform && <Badge>{PLATFORMS[channel.platform].label} · {info.label}</Badge>}
        </p>
        <p className="truncate text-[12.5px] text-fg-muted">
          {channel.handle}
          <span suppressHydrationWarning className="text-fg-subtle"> · {channel.lastUsedAt ? `last used ${formatDistanceToNow(new Date(channel.lastUsedAt), { addSuffix: true })}` : `added ${formatDistanceToNow(new Date(channel.createdAt), { addSuffix: true })}`}</span>
        </p>
        {!healthy && channel.lastError && <p className="mt-1 text-[12px] text-danger">{channel.lastError}</p>}
      </div>
      <Badge tone={healthy ? "success" : "danger"} dot>{healthy ? "Connected" : "Needs attention"}</Badge>
      {canManage && (
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" loading={pending} onClick={test}><Activity />Test</Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button size="icon-sm" variant="ghost" aria-label="Channel actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={onReconnect}><RefreshCw />Update credentials</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onSelect={remove}><Trash2 />Disconnect</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </div>
  );
}
