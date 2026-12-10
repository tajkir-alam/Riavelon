"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { useShell } from "./shell-context";

export function WorkspaceSwitcher({ collapsed }: { collapsed: boolean }) {
  const { workspace, workspaces } = useShell();
  const router = useRouter();
  const initial = workspace.name.trim()[0]?.toUpperCase() ?? "W";

  async function switchTo(id: string) {
    if (id === workspace.id) return;
    await authClient.organization.setActive({ organizationId: id });
    router.replace("/");
    router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className={cn("glass flex w-full items-center gap-2.5 rounded-xl p-2 text-left transition-colors hover:bg-surface-hover", collapsed && "justify-center")}>
          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-white/20 to-white/5 text-xs font-semibold ring-1 ring-white/10">{initial}</span>
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">{workspace.name}</span>
                <span className="block text-[11px] text-fg-subtle">Workspace</span>
              </span>
              <ChevronsUpDown className="size-3.5 text-fg-subtle" />
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
        {workspaces.map((w) => (
          <DropdownMenuItem key={w.id} onSelect={() => switchTo(w.id)}>
            <span className="grid size-5 place-items-center rounded-md bg-white/10 text-[10px] font-semibold">{w.name[0]?.toUpperCase()}</span>
            <span className="flex-1 truncate">{w.name}</span>
            {w.id === workspace.id && <Check className="text-primary" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/onboarding/workspace"><Plus />New workspace</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
