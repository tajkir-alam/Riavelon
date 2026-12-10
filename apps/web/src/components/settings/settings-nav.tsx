"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { Bot, CircleUser, KeyRound, Share2, UsersRound } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/settings/employee", label: "Employee", icon: Bot },
  { href: "/settings/tools", label: "Tools", icon: KeyRound },
  { href: "/settings/channels", label: "Channels", icon: Share2 },
  { href: "/settings/team", label: "Team", icon: UsersRound },
  { href: "/settings/account", label: "Account", icon: CircleUser },
];

export function SettingsNav() {
  const pathname = usePathname();
  return (
    <nav className="-mx-1 mb-8 flex gap-1 overflow-x-auto border-b border-border px-1" aria-label="Settings">
      {TABS.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn("relative flex shrink-0 items-center gap-2 px-3.5 pt-1 pb-3 text-[13px] font-medium transition-colors", active ? "text-fg" : "text-fg-muted hover:text-fg")}
          >
            <tab.icon className="size-4" />
            {tab.label}
            {active && <motion.span layoutId="settings-tab" className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-aurora" />}
          </Link>
        );
      })}
    </nav>
  );
}
