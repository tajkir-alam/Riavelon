"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUpRight, Building2, LayoutDashboard, LogOut, ShieldCheck, Users } from "lucide-react";
import { Button } from "@/components/ui";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { Initials } from "./initials";

const NAV = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/workspaces", label: "Workspaces", icon: Building2 },
];

export function AdminShell({ user, hasWorkspace, children }: { user: { name: string; email: string }; hasWorkspace: boolean; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const logout = async () => {
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-border bg-bg/70 backdrop-blur-2xl">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="/admin" className="flex min-w-0 items-center gap-2.5">
            <div className="grid size-8 shrink-0 place-items-center rounded-xl bg-aurora shadow-[0_0_24px_-4px_rgb(139_124_255/0.8)]">
              <span className="text-[15px] font-black text-white">R</span>
            </div>
            <span className="hidden text-[17px] font-semibold tracking-tight sm:inline">Riavelon</span>
            <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/12 px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-[#b9b0ff]">
              <ShieldCheck className="size-3" /> Super admin
            </span>
          </Link>

          <nav className="ml-6 hidden items-center gap-1 md:flex" aria-label="Super admin">
            {NAV.map((item) => (
              <NavTab key={item.href} {...item} active={item.exact ? pathname === item.href : pathname.startsWith(item.href)} />
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link href={hasWorkspace ? "/" : "/onboarding/workspace"}>
                {hasWorkspace ? "My workspace" : "Create a workspace"} <ArrowUpRight />
              </Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="rounded-full ring-1 ring-white/15 transition hover:ring-white/30" aria-label="Account menu">
                  <Initials name={user.name} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-60">
                <DropdownMenuLabel>Signed in as</DropdownMenuLabel>
                <div className="px-2.5 pb-2">
                  <p className="truncate text-[13px] font-medium">{user.name}</p>
                  <p className="truncate text-xs text-fg-subtle">{user.email}</p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild className="sm:hidden">
                  <Link href={hasWorkspace ? "/" : "/onboarding/workspace"}><ArrowUpRight />{hasWorkspace ? "My workspace" : "Create a workspace"}</Link>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => logout()}>
                  <LogOut />Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <nav className="flex gap-1 overflow-x-auto px-4 pb-2 sm:px-6 md:hidden" aria-label="Super admin">
          {NAV.map((item) => (
            <NavTab key={item.href} {...item} active={item.exact ? pathname === item.href : pathname.startsWith(item.href)} />
          ))}
        </nav>
      </header>

      <main className="flex-1">{children}</main>
    </div>
  );
}

function NavTab({ href, label, icon: Icon, active }: { href: string; label: string; icon: typeof Users; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors",
        active ? "bg-white/[0.08] text-fg" : "text-fg-muted hover:bg-surface-hover hover:text-fg",
      )}
    >
      <Icon className="size-4" />
      {label}
    </Link>
  );
}
