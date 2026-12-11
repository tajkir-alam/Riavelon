"use client";

import { useState, useTransition } from "react";
import { useOnChange } from "@/lib/use-on-change";
import { ExternalLink, Eye, EyeOff, Hand, Lock, PlugZap, Webhook } from "lucide-react";
import { toast } from "sonner";
import { PLATFORM_IDS, PLATFORMS, type PlatformId } from "@riavelon/core/domain";
import { ADAPTERS_INFO, type AdapterId, type CredentialField } from "@riavelon/core/publishing";
import { PlatformGlyph } from "@/components/posts/platform";
import { Button, Field, Input } from "@/components/ui";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { connectChannelAction } from "@/features/channels/actions";
import type { ChannelDTO } from "@/features/channels/dto";

export function AdapterIcon({ adapter, size = 28 }: { adapter: AdapterId; size?: number }) {
  const platform = ADAPTERS_INFO[adapter].platform;
  if (platform) return <PlatformGlyph platform={platform} size={size} />;
  const Icon = adapter === "webhook" ? Webhook : Hand;
  return (
    <span className="grid shrink-0 place-items-center rounded-[28%] bg-aurora-soft text-fg ring-1 ring-white/15" style={{ width: size, height: size }}>
      <Icon style={{ width: size * 0.5, height: size * 0.5 }} />
    </span>
  );
}

function SecretInput({ field, value, onChange }: { field: CredentialField; value: string; onChange: (value: string) => void }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input type={shown ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} placeholder={field.placeholder} autoComplete="off" spellCheck={false} className="pr-10 font-mono text-[13px]" />
      <button type="button" onClick={() => setShown((s) => !s)} className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1.5 text-fg-subtle hover:text-fg" aria-label={shown ? "Hide" : "Show"}>
        {shown ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
      </button>
    </div>
  );
}

export function ConnectDialog({ adapter, replace, open, onOpenChange, onConnected }: {
  adapter: AdapterId | null;
  replace?: ChannelDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConnected: (channel: ChannelDTO) => void;
}) {
  const info = adapter ? ADAPTERS_INFO[adapter] : null;
  const [values, setValues] = useState<Record<string, string>>({});
  const [target, setTarget] = useState<PlatformId>("tiktok");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useOnChange(open, (isOpen) => {
    if (!isOpen) return;
    setValues({});
    setError(null);
    setTarget(replace?.platform ?? "tiktok");
  });

  if (!info || !adapter) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await connectChannelAction({ adapter, target: info.platform ? undefined : target, credentials: values, replaceId: replace?.id });
      if (!res.ok) return setError(res.error);
      toast.success(`${replace ? "Reconnected" : "Connected"} ${res.data.name} (${res.data.handle})`);
      onConnected(res.data);
      onOpenChange(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader
          icon={<AdapterIcon adapter={adapter} size={26} />}
          title={replace ? `Reconnect ${replace.name}` : `Connect ${info.label}`}
          description={info.description}
        />
        <form onSubmit={submit} className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_220px]">
          <div className="space-y-4">
            {!info.platform && (
              <Field label="Posts for" hint={adapter === "manual" ? "Posts for this platform land in your Inbox, ready to copy." : "Posts for this platform are sent to your endpoint."}>
                <Select
                  value={target}
                  onValueChange={(v) => setTarget(v as PlatformId)}
                  disabled={!!replace}
                  options={PLATFORM_IDS.map((p) => ({ value: p, label: PLATFORMS[p].label, icon: <PlatformGlyph platform={p} size={16} /> }))}
                />
              </Field>
            )}
            {info.fields.map((field) => (
              <Field key={field.key} label={<>{field.label}{field.optional && <span className="ml-1 font-normal text-fg-subtle">(optional)</span>}</>} hint={field.help}>
                {field.type === "secret" ? (
                  <SecretInput field={field} value={values[field.key] ?? ""} onChange={(v) => setValues((s) => ({ ...s, [field.key]: v }))} />
                ) : (
                  <Input type={field.type === "url" ? "url" : "text"} value={values[field.key] ?? ""} onChange={(e) => setValues((s) => ({ ...s, [field.key]: e.target.value }))} placeholder={field.placeholder} autoComplete="off" spellCheck={false} />
                )}
              </Field>
            ))}
            {error && <p className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2.5 text-[13px] text-danger">{error}</p>}
            <p className="flex items-center gap-1.5 text-[11.5px] text-fg-subtle"><Lock className="size-3" />Credentials are verified with {info.label} and stored encrypted (AES-256-GCM). Nobody can read them back.</p>
          </div>
          <div className="rounded-2xl border border-border bg-white/[0.02] p-4">
            <p className="label-mono mb-3">How to get these</p>
            <ol className="space-y-3">
              {info.guide.map((step, i) => (
                <li key={i} className="flex gap-2.5 text-[12.5px] leading-relaxed text-fg-muted">
                  <span className="grid size-5 shrink-0 place-items-center rounded-full bg-aurora-soft font-mono text-[10px] text-fg">{i + 1}</span>
                  {step}
                </li>
              ))}
            </ol>
            {info.docsUrl && (
              <a href={info.docsUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1 text-[12.5px] text-accent hover:underline">
                Open {info.label} settings <ExternalLink className="size-3" />
              </a>
            )}
          </div>
          <DialogFooter className="md:col-span-2 mt-0">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={pending}><PlugZap />{pending ? "Verifying…" : replace ? "Verify & reconnect" : "Verify & connect"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
