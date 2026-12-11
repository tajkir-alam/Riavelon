"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Menu, Plus, Search, Settings, ShieldCheck, Undo2 } from "lucide-react";
import { Button, Kbd } from "@/components/ui";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { authClient } from "@/lib/auth-client";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { useReturnToAdmin } from "./impersonation-banner";
import { NAV_GROUPS, SETTINGS_ITEM, isActive } from "./nav";
import { useShell } from "./shell-context";
import { useUi } from "./ui-store";

export function Topbar() {
  const { user, superAdmin, impersonating } = useShell();
  const router = useRouter();
  const returnToAdmin = useReturnToAdmin();
  const logout = async () => {
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  };
  const setPaletteOpen = useUi((s) => s.setPaletteOpen);
  const setAssignOpen = useUi((s) => s.setAssignOpen);
  const setMobileNavOpen = useUi((s) => s.setMobileNavOpen);
  const initials = user.name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-bg/60 px-4 backdrop-blur-2xl sm:px-6 lg:px-8">
      <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setMobileNavOpen(true)} aria-label="Open menu">
        <Menu />
      </Button>
      <button
        onClick={() => setPaletteOpen(true)}
        className="glass flex h-9 w-full max-w-md items-center gap-2.5 rounded-xl px-3 text-[13px] text-fg-subtle transition-colors hover:border-border-strong hover:text-fg-muted"
      >
        <Search className="size-4" />
        <span className="flex-1 text-left">Search or jump to…</span>
        <Kbd className="hidden sm:inline-flex">Ctrl K</Kbd>
      </button>
      <div className="ml-auto flex items-center gap-2">
        <Button variant="primary" size="sm" onClick={() => setAssignOpen(true)}>
          <Plus />
          <span className="hidden sm:inline">Assign work</span>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="ml-1 grid size-9 place-items-center rounded-full bg-gradient-to-br from-white/20 to-white/5 text-xs font-semibold ring-1 ring-white/15 transition hover:ring-white/30">{initials}</button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-56">
            <DropdownMenuLabel>Signed in as</DropdownMenuLabel>
            <div className="px-2.5 pb-2">
              <p className="truncate text-[13px] font-medium">{user.name}</p>
              <p className="truncate text-xs text-fg-subtle">{user.email}</p>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/settings"><Settings />Settings</Link>
            </DropdownMenuItem>
            {superAdmin && (
              <DropdownMenuItem asChild>
                <Link href="/admin"><ShieldCheck />Super admin</Link>
              </DropdownMenuItem>
            )}
            {impersonating && (
              <DropdownMenuItem onSelect={() => returnToAdmin(user.id)}>
                <Undo2 />Back to super admin
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => logout()}>
              <LogOut />Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

export function MobileNav() {
  const pathname = usePathname();
  const open = useUi((s) => s.mobileNavOpen);
  const setOpen = useUi((s) => s.setMobileNavOpen);
  const { superAdmin } = useShell();
  const account = superAdmin ? [SETTINGS_ITEM, { href: "/admin", label: "Super admin", icon: ShieldCheck }] : [SETTINGS_ITEM];
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent title="Riavelon" width="max-w-xs" className="!right-auto !left-2">
        <nav className="p-3">
          {[...NAV_GROUPS, { label: "Account", items: account }].map((group) => (
            <div key={group.label} className="mb-4">
              <div className="label-mono mb-1.5 px-3">{group.label}</div>
              {group.items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={cn("flex h-10 items-center gap-3 rounded-xl px-3 text-sm", isActive(pathname, item.href) ? "bg-white/[0.07] text-fg" : "text-fg-muted")}
                >
                  <item.icon className="size-4" />
                  {item.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
