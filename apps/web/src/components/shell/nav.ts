import {
  BarChart3,
  BookOpenText,
  CalendarDays,
  Clapperboard,
  Images,
  Inbox,
  KanbanSquare,
  LayoutDashboard,
  ListChecks,
  Palette,
  PenSquare,
  Repeat,
  Settings,
  type LucideIcon,
} from "lucide-react";

export type BadgeKey = "review" | "inbox" | "active";
export type NavItem = { href: string; label: string; icon: LucideIcon; badgeKey?: BadgeKey };

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Work",
    items: [
      { href: "/", label: "Desk", icon: LayoutDashboard },
      { href: "/assignments", label: "Assignments", icon: KanbanSquare, badgeKey: "active" },
      { href: "/review", label: "Review", icon: ListChecks, badgeKey: "review" },
      { href: "/inbox", label: "Inbox", icon: Inbox, badgeKey: "inbox" },
    ],
  },
  {
    label: "Output",
    items: [
      { href: "/calendar", label: "Calendar", icon: CalendarDays },
      { href: "/posts", label: "Posts", icon: PenSquare },
      { href: "/studio", label: "Design Studio", icon: Palette },
      { href: "/videos", label: "Video Editor", icon: Clapperboard },
      { href: "/assets", label: "Assets", icon: Images },
    ],
  },
  {
    label: "Management",
    items: [
      { href: "/responsibilities", label: "Responsibilities", icon: Repeat },
      { href: "/handbook", label: "Handbook", icon: BookOpenText },
      { href: "/performance", label: "Performance", icon: BarChart3 },
    ],
  },
];

export const SETTINGS_ITEM: NavItem = { href: "/settings", label: "Settings", icon: Settings };

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
