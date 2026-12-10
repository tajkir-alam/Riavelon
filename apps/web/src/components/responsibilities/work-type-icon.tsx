import type { AssignmentType } from "@riavelon/core/db/schema";
import { STATUS_META, WORK_HUES, WORK_ICONS } from "@/components/assignments/meta";
import { cn } from "@/lib/utils";

export const WORK_TYPE_ICONS = WORK_ICONS;
export const STATUS_LABELS = STATUS_META;

export function WorkTypeIcon({ type, className }: { type: AssignmentType; className?: string }) {
  const Icon = WORK_ICONS[type];
  return (
    <span
      className={cn("grid size-10 shrink-0 place-items-center rounded-xl ring-1 ring-white/10 [&_svg]:size-[18px]", className)}
      style={{ background: `${WORK_HUES[type]}1f`, color: WORK_HUES[type] }}
    >
      <Icon aria-hidden />
    </span>
  );
}
