import { CalendarRange, Clapperboard, Megaphone, MessageSquareText, Palette, Recycle, Telescope, type LucideIcon } from "lucide-react";
import type { AssignmentStatus, AssignmentType } from "@riavelon/core/db/schema";
import type { BadgeTone } from "@/components/ui/badge";

export const WORK_ICONS: Record<AssignmentType, LucideIcon> = {
  posts: MessageSquareText,
  campaign: Megaphone,
  graphic: Palette,
  video: Clapperboard,
  content_plan: CalendarRange,
  repurpose: Recycle,
  research: Telescope,
};

export const WORK_HUES: Record<AssignmentType, string> = {
  posts: "#8b7cff",
  campaign: "#f472d0",
  graphic: "#22d3ee",
  video: "#fb923c",
  content_plan: "#34d399",
  repurpose: "#facc15",
  research: "#60a5fa",
};

export const STATUS_META: Record<AssignmentStatus, { label: string; tone: BadgeTone; column: string }> = {
  todo: { label: "To do", tone: "neutral", column: "Queued" },
  in_progress: { label: "In progress", tone: "primary", column: "In progress" },
  waiting: { label: "Waiting on you", tone: "warning", column: "Waiting on you" },
  review: { label: "In review", tone: "accent", column: "Ready for review" },
  done: { label: "Done", tone: "success", column: "Done" },
  cancelled: { label: "Cancelled", tone: "neutral", column: "Cancelled" },
};

export const PRIORITY_META = {
  low: { label: "Low", tone: "neutral" },
  normal: { label: "Normal", tone: "neutral" },
  high: { label: "High", tone: "warning" },
  urgent: { label: "Urgent", tone: "danger" },
} as const satisfies Record<string, { label: string; tone: BadgeTone }>;
