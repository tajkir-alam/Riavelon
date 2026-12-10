"use client";

/* eslint-disable @next/next/no-img-element */
import { Fragment, useState } from "react";
import { format } from "date-fns";
import {
  BarChart2,
  Bookmark,
  Eye,
  Globe2,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Music2,
  Play,
  Repeat2,
  Send,
  Share2,
  ThumbsUp,
} from "lucide-react";
import { PLATFORMS, type PlatformId } from "@riavelon/core/domain";
import { useShell } from "@/components/shell/shell-context";
import type { AssetDTO } from "@/features/assets/dto";
import { cn } from "@/lib/utils";

export type PreviewMedia = Pick<AssetDTO, "id" | "kind" | "url" | "name" | "width" | "height">;
export type PreviewAccount = { name: string; handle: string; hue?: number };

type Props = { platform: PlatformId; text: string; media: PreviewMedia[]; account?: PreviewAccount; when?: string | null; className?: string };

const TOKEN_RE = /(https?:\/\/[^\s]+|#[\p{L}\p{N}_]+|@[\w.]+)/gu;

function RichText({ text, color, limit, moreLabel = "more", prefix, className }: { text: string; color: string; limit?: number; moreLabel?: string; prefix?: React.ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const cut = limit && !open && text.length > limit;
  const shown = cut ? text.slice(0, limit).trimEnd() : text;
  return (
    <p className={cn("break-words whitespace-pre-wrap", className)}>
      {prefix}
      {shown.split(TOKEN_RE).map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} style={{ color }}>{part.startsWith("http") ? part.replace(/^https?:\/\/(www\.)?/, "").slice(0, 32) + (part.length > 40 ? "…" : "") : part}</span>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
      {cut && (
        <button type="button" onClick={() => setOpen(true)} className="ml-1 text-current opacity-55 hover:opacity-90">
          …{moreLabel}
        </button>
      )}
    </p>
  );
}

function Avatar({ account, size = 36, square, ring }: { account: PreviewAccount; size?: number; square?: boolean; ring?: boolean }) {
  const hue = account.hue ?? 262;
  const initial = account.name.trim().charAt(0).toUpperCase() || "N";
  const inner = (
    <span
      className={cn("grid shrink-0 place-items-center font-semibold text-white", square ? "rounded-[22%]" : "rounded-full")}
      style={{ width: size, height: size, fontSize: size * 0.42, background: `linear-gradient(135deg, hsl(${hue} 80% 62%), hsl(${(hue + 60) % 360} 85% 55%))` }}
    >
      {initial}
    </span>
  );
  if (!ring) return inner;
  return <span className="rounded-full bg-[conic-gradient(from_200deg,#f9ce34,#ee2a7b,#6228d7,#f9ce34)] p-[2px]"><span className="block rounded-full bg-black p-[2px]">{inner}</span></span>;
}

function MediaTile({ item, className, contain }: { item: PreviewMedia; className?: string; contain?: boolean }) {
  return (
    <div className={cn("relative overflow-hidden bg-black/40", className)}>
      {item.kind === "video" ? (
        <>
          <video src={`${item.url}#t=0.5`} preload="metadata" muted playsInline className={cn("size-full", contain ? "object-contain" : "object-cover")} />
          <span className="absolute inset-0 grid place-items-center"><span className="grid size-11 place-items-center rounded-full bg-black/55 backdrop-blur"><Play className="size-5 fill-white text-white" /></span></span>
        </>
      ) : (
        <img src={item.url} alt={item.name} loading="lazy" className={cn("size-full", contain ? "object-contain" : "object-cover")} />
      )}
    </div>
  );
}

function ratioOf(item: PreviewMedia, min = 0.8, max = 1.91) {
  if (!item.width || !item.height) return 1;
  return Math.min(max, Math.max(min, item.width / item.height));
}

function MediaGrid({ media, rounded = "rounded-2xl", border, single }: { media: PreviewMedia[]; rounded?: string; border?: boolean; single?: { min?: number; max?: number } }) {
  if (!media.length) return null;
  const frame = cn("overflow-hidden", rounded, border && "border border-white/10");
  if (media.length === 1) {
    return <div className={frame} style={{ aspectRatio: ratioOf(media[0], single?.min, single?.max) }}><MediaTile item={media[0]} className="size-full" /></div>;
  }
  if (media.length === 3) {
    return (
      <div className={cn(frame, "grid aspect-[16/10] grid-cols-2 grid-rows-2 gap-0.5")}>
        <MediaTile item={media[0]} className="row-span-2" />
        <MediaTile item={media[1]} />
        <MediaTile item={media[2]} />
      </div>
    );
  }
  const shown = media.slice(0, 4);
  return (
    <div className={cn(frame, "grid gap-0.5", media.length === 2 ? "aspect-[16/9] grid-cols-2" : "aspect-[16/10] grid-cols-2 grid-rows-2")}>
      {shown.map((m, i) => (
        <div key={m.id} className="relative">
          <MediaTile item={m} className="size-full" />
          {i === 3 && media.length > 4 && <span className="absolute inset-0 grid place-items-center bg-black/55 text-xl font-semibold text-white">+{media.length - 4}</span>}
        </div>
      ))}
    </div>
  );
}

function Carousel({ media, aspect }: { media: PreviewMedia[]; aspect: number }) {
  const [index, setIndex] = useState(0);
  if (!media.length) return <div className="grid place-items-center bg-white/[0.03] text-xs text-white/40" style={{ aspectRatio: aspect }}>Add an image or video</div>;
  return (
    <div className="relative">
      <div style={{ aspectRatio: aspect }}><MediaTile item={media[index]} className="size-full" /></div>
      {media.length > 1 && (
        <>
          <span className="absolute top-2.5 right-2.5 rounded-full bg-black/60 px-2 py-0.5 font-mono text-[10px] text-white">{index + 1}/{media.length}</span>
          <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1">
            {media.map((m, i) => (
              <button key={m.id} type="button" aria-label={`Show item ${i + 1}`} onClick={() => setIndex(i)} className={cn("size-1.5 rounded-full transition-all", i === index ? "bg-white" : "bg-white/45")} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 20) || "yourbrand";

function handleFor(platform: PlatformId, account: PreviewAccount) {
  const base = account.handle.replace(/^@/, "") || slug(account.name);
  if (platform === "bluesky") return `@${base.includes(".") ? base : `${base}.bsky.social`}`;
  if (platform === "mastodon") return `@${base.includes("@") ? base : `${base}@mastodon.social`}`;
  return `@${base}`;
}

function timeLabel(when?: string | null, style: "short" | "long" = "short") {
  if (!when) return "now";
  const d = new Date(when);
  return style === "long" ? format(d, "MMMM d") : format(d, "MMM d");
}

const Action = ({ icon: Icon, label, className }: { icon: React.ComponentType<{ className?: string }>; label?: string; className?: string }) => (
  <span className={cn("inline-flex items-center gap-1.5", className)}>
    <Icon className="size-[18px]" />
    {label && <span className="text-[12px]">{label}</span>}
  </span>
);

export function PostPreview({ platform, text, media, account: accountProp, when, className }: Props) {
  const shell = useShell();
  const account = accountProp ?? { name: shell.workspace.name, handle: slug(shell.workspace.name), hue: shell.employee.hue };
  const color = PLATFORMS[platform].color;
  const handle = handleFor(platform, account);
  const visual = media.filter((m) => m.kind === "image" || m.kind === "video");

  if (platform === "instagram") {
    return (
      <div className={cn("overflow-hidden rounded-2xl border border-white/10 bg-black text-[13px] text-white", className)}>
        <div className="flex items-center gap-2.5 px-3 py-2.5">
          <Avatar account={account} size={30} ring />
          <span className="font-semibold">{handle.slice(1)}</span>
          <MoreHorizontal className="ml-auto size-4" />
        </div>
        <Carousel media={visual} aspect={visual[0] ? ratioOf(visual[0], 0.8, 1.91) : 0.8} />
        <div className="flex items-center gap-4 px-3 pt-3">
          <Heart className="size-[22px]" />
          <MessageCircle className="size-[22px] -scale-x-100" />
          <Send className="size-[21px]" />
          <Bookmark className="ml-auto size-[22px]" />
        </div>
        <div className="px-3 pt-2 pb-3">
          <RichText text={text} color="#e0f1ff" limit={125} prefix={<span className="mr-1.5 font-semibold">{handle.slice(1)}</span>} className="leading-snug" />
          <p className="mt-1.5 text-[10px] tracking-wide text-white/45 uppercase">{timeLabel(when, "long")}</p>
        </div>
      </div>
    );
  }

  if (platform === "facebook" || platform === "linkedin") {
    const li = platform === "linkedin";
    return (
      <div className={cn("overflow-hidden rounded-2xl border border-white/10 text-[13.5px] text-white/90", li ? "bg-[#1b1f23]" : "bg-[#242526]", className)}>
        <div className="flex items-start gap-2.5 px-4 pt-3.5">
          <Avatar account={account} size={li ? 44 : 38} square={li} />
          <div className="min-w-0 leading-tight">
            <p className="truncate font-semibold text-white">{account.name}</p>
            {li && <p className="text-[11.5px] text-white/55">1,284 followers</p>}
            <p className="mt-0.5 flex items-center gap-1 text-[11.5px] text-white/55">{timeLabel(when)} · <Globe2 className="size-3" /></p>
          </div>
          <MoreHorizontal className="ml-auto size-5 text-white/60" />
        </div>
        <RichText text={text} color={li ? "#71b7fb" : "#4599ff"} limit={li ? 210 : 480} moreLabel={li ? "more" : "See more"} className="px-4 pt-2.5 pb-3 leading-relaxed" />
        <MediaGrid media={visual} rounded="rounded-none" single={{ min: li ? 0.75 : 0.8, max: 1.91 }} />
        <div className="flex items-center justify-between px-4 py-2 text-[11.5px] text-white/50">
          <span className="flex items-center gap-1"><span className="grid size-4 place-items-center rounded-full" style={{ background: color }}><ThumbsUp className="size-2.5 fill-white text-white" /></span> 48</span>
          <span>6 comments · 3 {li ? "reposts" : "shares"}</span>
        </div>
        <div className="mx-4 grid grid-cols-4 border-t border-white/10 py-1.5 text-white/65">
          <Action icon={ThumbsUp} label="Like" className="justify-center py-1" />
          <Action icon={MessageCircle} label="Comment" className="justify-center py-1" />
          <Action icon={li ? Repeat2 : Share2} label={li ? "Repost" : "Share"} className="justify-center py-1" />
          <Action icon={Send} label="Send" className="justify-center py-1" />
        </div>
      </div>
    );
  }

  if (platform === "tiktok") {
    return (
      <div className={cn("relative mx-auto aspect-[9/16] w-full max-w-[300px] overflow-hidden rounded-[28px] border border-white/10 bg-black text-white", className)}>
        {visual[0] ? <MediaTile item={visual[0]} className="absolute inset-0" /> : <div className="absolute inset-0 grid place-items-center text-xs text-white/40">Add a vertical video</div>}
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/85 to-transparent" />
        <div className="absolute right-2.5 bottom-24 flex flex-col items-center gap-4 text-[11px]">
          <Avatar account={account} size={40} />
          <Action icon={Heart} /><span className="-mt-3">12.4K</span>
          <Action icon={MessageCircle} /><span className="-mt-3">318</span>
          <Action icon={Bookmark} /><span className="-mt-3">902</span>
          <Action icon={Share2} />
        </div>
        <div className="absolute inset-x-3 bottom-4 pr-12 text-[12.5px]">
          <p className="font-semibold">{handle}</p>
          <RichText text={text} color="#fff" limit={90} className="mt-1 leading-snug font-normal" />
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-white/80"><Music2 className="size-3" /> original sound · {account.name}</p>
        </div>
      </div>
    );
  }

  if (platform === "telegram") {
    return (
      <div className={cn("overflow-hidden rounded-2xl border border-white/10 bg-[#0e1621] p-3 text-[13.5px] text-white", className)}>
        <div className="mb-3 flex items-center gap-2.5">
          <Avatar account={account} size={34} />
          <div className="leading-tight"><p className="font-semibold">{account.name}</p><p className="text-[11px] text-white/45">2,341 subscribers</p></div>
        </div>
        <div className="max-w-[92%] overflow-hidden rounded-2xl rounded-bl-md bg-[#182533]">
          <MediaGrid media={visual} rounded="rounded-none" />
          {text && <RichText text={text} color="#6ab3f3" className="px-3 pt-2 leading-snug" />}
          <p className="flex items-center justify-end gap-1 px-3 pt-1 pb-2 text-[10.5px] text-white/40"><Eye className="size-3" /> 1.2K · {when ? format(new Date(when), "HH:mm") : "now"}</p>
        </div>
      </div>
    );
  }

  if (platform === "discord") {
    return (
      <div className={cn("flex gap-3 rounded-2xl border border-white/10 bg-[#313338] p-3.5 text-[14px] text-[#dbdee1]", className)}>
        <Avatar account={account} size={38} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 leading-tight">
            <span className="font-medium text-white">{account.name}</span>
            <span className="rounded bg-[#5865f2] px-1 text-[9.5px] font-semibold text-white">APP</span>
            <span className="text-[11px] text-white/40">{when ? format(new Date(when), "MM/dd/yyyy h:mm a") : "Today"}</span>
          </p>
          <RichText text={text} color="#00a8fc" className="mt-1 leading-snug" />
          {visual.length > 0 && <div className="mt-2 max-w-[400px]"><MediaGrid media={visual} rounded="rounded-lg" /></div>}
        </div>
      </div>
    );
  }

  const isX = platform === "x";
  const isThreads = platform === "threads";
  return (
    <div className={cn("flex gap-3 rounded-2xl border border-white/10 p-3.5 text-[14px] text-white", isX || isThreads ? "bg-black" : platform === "bluesky" ? "bg-[#161e27]" : "bg-[#191b22]", className)}>
      <Avatar account={account} size={40} square={platform === "mastodon"} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-[13.5px] leading-tight">
          <span className="truncate font-bold">{isThreads ? handle.slice(1) : account.name}</span>
          {!isThreads && <span className="truncate text-white/45">{handle}</span>}
          <span className="shrink-0 text-white/45">· {when ? format(new Date(when), "MMM d") : "now"}</span>
          <MoreHorizontal className="ml-auto size-4 shrink-0 text-white/45" />
        </p>
        <RichText text={text} color={isThreads ? "#a6c8ff" : color === "#E7E9EA" ? "#1d9bf0" : color} className="mt-1 leading-snug" />
        {visual.length > 0 && <div className="mt-2.5"><MediaGrid media={visual} border single={{ min: 0.75, max: 1.91 }} /></div>}
        <div className={cn("mt-3 flex items-center text-white/50", isThreads ? "gap-5" : "justify-between pr-6")}>
          <Action icon={isThreads ? Heart : MessageCircle} label={isThreads ? undefined : "12"} />
          <Action icon={isThreads ? MessageCircle : Repeat2} label={isThreads ? undefined : "8"} />
          <Action icon={isThreads ? Repeat2 : Heart} label={isThreads ? undefined : "96"} />
          {isX ? <Action icon={BarChart2} label="2.1K" /> : <Action icon={isThreads ? Send : Share2} />}
        </div>
      </div>
    </div>
  );
}
