import { AlertTriangle, CalendarCheck2, CheckCircle2, Eye, Loader2, MessageSquareWarning, PencilLine } from "lucide-react";
import type { PostStatus } from "@riavelon/core/db/schema";
import { Badge, type BadgeTone } from "@/components/ui";

export const POST_STATUS: Record<PostStatus, { label: string; tone: BadgeTone; color: string; icon: React.ComponentType<{ className?: string }> }> = {
  draft: { label: "Draft", tone: "neutral", color: "#8b8fa8", icon: PencilLine },
  in_review: { label: "In review", tone: "primary", color: "#8b7cff", icon: Eye },
  changes_requested: { label: "Changes requested", tone: "warning", color: "#f5b544", icon: MessageSquareWarning },
  approved: { label: "Scheduled", tone: "accent", color: "#22d3ee", icon: CalendarCheck2 },
  publishing: { label: "Publishing", tone: "pink", color: "#f472d0", icon: Loader2 },
  published: { label: "Published", tone: "success", color: "#34d399", icon: CheckCircle2 },
  failed: { label: "Failed", tone: "danger", color: "#f87171", icon: AlertTriangle },
};

export function PostStatusBadge({ status, scheduled = true, className }: { status: PostStatus; scheduled?: boolean; className?: string }) {
  const meta = POST_STATUS[status];
  const Icon = meta.icon;
  const label = status === "approved" && !scheduled ? "Approved" : meta.label;
  return (
    <Badge tone={meta.tone} className={className}>
      <Icon className={status === "publishing" ? "animate-spin" : undefined} />
      {label}
    </Badge>
  );
}
