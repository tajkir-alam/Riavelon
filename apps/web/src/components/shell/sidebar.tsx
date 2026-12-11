"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { RiavelonOrb } from "@/components/riavelon/orb";
import { WorkspaceSwitcher } from "./workspace-switcher";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { isOnShift } from "@riavelon/core/shift";
import { NAV_GROUPS, SETTINGS_ITEM, isActive, type NavItem } from "./nav";
import { useShell } from "./shell-context";

const SIDEBAR_KEY = "riavelon:sidebar";
const sidebarListeners = new Set<() => void>();
const subscribeSidebar = (listener: () => void) => {
  sidebarListeners.add(listener);
  return () => void sidebarListeners.delete(listener);
};
const isCollapsedStored = () => localStorage.getItem(SIDEBAR_KEY) === "collapsed";

const COMPACT_QUERY = "(max-width: 1023px)";
const subscribeCompact = (listener: () => void) => {
  const query = window.matchMedia(COMPACT_QUERY);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};
const isCompactScreen = () => window.matchMedia(COMPACT_QUERY).matches;

export function Sidebar() {
  const stored = useSyncExternalStore(subscribeSidebar, isCollapsedStored, () => false);
  const compact = useSyncExternalStore(subscribeCompact, isCompactScreen, () => false);
  const collapsed = stored || compact;
  const toggle = () => {
    localStorage.setItem(SIDEBAR_KEY, stored ? "open" : "collapsed");
    sidebarListeners.forEach((listener) => listener());
  };

  return (
    <aside
      className={cn(
        "sticky top-0 z-30 hidden h-dvh shrink-0 flex-col border-r border-border bg-bg-elevated/70 backdrop-blur-2xl transition-[width] duration-300 md:flex",
        collapsed ? "w-[76px]" : "w-[252px]",
      )}
    >
      <div className={cn("flex h-16 items-center gap-2.5 px-5", collapsed && "justify-center px-0")}>
        <Link href="/" className="flex items-center gap-2.5">
          <div className="grid size-8 place-items-center rounded-xl bg-aurora shadow-[0_0_24px_-4px_rgb(139_124_255/0.8)]">
            <span className="text-[15px] font-black text-white">R</span>
          </div>
          {!collapsed && <span className="text-[17px] font-semibold tracking-tight">Riavelon</span>}
        </Link>
        {!collapsed && (
          <button onClick={toggle} className="ml-auto rounded-lg p-1.5 text-fg-subtle transition-colors hover:bg-surface-hover hover:text-fg" aria-label="Collapse sidebar">
            <PanelLeftClose className="size-4" />
          </button>
        )}
      </div>

      <div className="px-3 pb-1">
        <WorkspaceSwitcher collapsed={collapsed} />
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="mt-4 first:mt-1">
            {!collapsed && <div className="label-mono mb-1.5 px-3 text-[10px]">{group.label}</div>}
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => (
                <NavLink key={item.href} item={item} collapsed={collapsed} />
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-border p-3">
        <ul className="mb-2">
          <NavLink item={SETTINGS_ITEM} collapsed={collapsed} />
          {collapsed && !compact && (
            <li>
              <button onClick={toggle} className="flex h-9 w-full items-center justify-center rounded-xl text-fg-subtle hover:bg-surface-hover hover:text-fg" aria-label="Expand sidebar">
                <PanelLeftOpen className="size-4" />
              </button>
            </li>
          )}
        </ul>
        <EmployeeCard collapsed={collapsed} />
      </div>
    </aside>
  );
}

function NavLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const pathname = usePathname();
  const { counts } = useShell();
  const active = isActive(pathname, item.href);
  const badge = item.badgeKey ? counts[item.badgeKey] : 0;
  const Icon = item.icon;

  const link = (
    <Link
      href={item.href}
      className={cn(
        "group relative flex h-9 items-center gap-3 rounded-xl px-3 text-[13.5px] font-medium transition-colors",
        active ? "text-fg" : "text-fg-muted hover:bg-surface-hover hover:text-fg",
        collapsed && "justify-center px-0",
      )}
    >
      {active && (
        <motion.span
          layoutId="nav-active"
          className="absolute inset-0 rounded-xl border border-white/10 bg-gradient-to-r from-primary/20 via-primary/8 to-transparent shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]"
          transition={{ type: "spring", stiffness: 500, damping: 40 }}
        />
      )}
      {active && <span className="absolute top-1/2 -left-3 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-aurora" />}
      <Icon className={cn("relative size-[17px] shrink-0", active ? "text-primary" : "text-fg-subtle group-hover:text-fg-muted")} />
      {!collapsed && <span className="relative truncate">{item.label}</span>}
      {badge > 0 && (
        <span
          className={cn(
            "relative ml-auto grid h-5 min-w-5 place-items-center rounded-full px-1.5 font-mono text-[10px] font-semibold",
            item.badgeKey === "review" ? "bg-pink/20 text-pink" : item.badgeKey === "inbox" ? "bg-accent/20 text-accent" : "bg-white/10 text-fg-muted",
            collapsed && "absolute -top-0.5 -right-0.5 ml-0 h-4 min-w-4 px-1",
          )}
        >
          {badge}
        </span>
      )}
    </Link>
  );

  return <li>{collapsed ? <Tooltip content={item.label} side="right">{link}</Tooltip> : link}</li>;
}

function EmployeeCard({ collapsed }: { collapsed: boolean }) {
  const { employee, tools, working, counts } = useShell();
  const [onShift, setOnShift] = useState(true);
  useEffect(() => {
    const update = () => setOnShift(isOnShift(employee.workStart, employee.workEnd, employee.timezone));
    update();
    const timer = setInterval(update, 60_000);
    return () => clearInterval(timer);
  }, [employee]);

  const offline = tools === "missing";
  const state = offline ? "offline" : working > 0 ? "working" : "idle";
  const status = offline
    ? "Tools not connected"
    : working > 0
      ? `Working on ${working} assignment${working > 1 ? "s" : ""}`
      : onShift
        ? "On shift · ready"
        : `Off shift · back ${employee.workStart}`;

  return (
    <Link href={offline ? "/settings/tools" : counts.waiting ? "/inbox" : "/assignments"} className={cn("glass flex items-center gap-3 rounded-2xl p-2.5 transition-colors hover:bg-surface-hover", collapsed && "justify-center p-2")}>
      <RiavelonOrb size={collapsed ? 30 : 34} state={state} hue={employee.hue} />
      {!collapsed && (
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold">{employee.name}</p>
          <p className="flex items-center gap-1.5 truncate text-[11px] text-fg-muted">
            <span className={cn("size-1.5 shrink-0 rounded-full", offline ? "bg-warning" : working ? "animate-pulse bg-accent" : onShift ? "bg-success" : "bg-fg-subtle")} />
            {status}
          </p>
        </div>
      )}
    </Link>
  );
}
