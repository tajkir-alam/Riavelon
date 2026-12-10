"use client";

import { Command } from "cmdk";
import { Dialog as D } from "radix-ui";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Clapperboard, KanbanSquare, Palette, PenSquare, Repeat, Search, Upload } from "lucide-react";
import { Kbd } from "@/components/ui";
import { NAV_GROUPS, SETTINGS_ITEM } from "./nav";
import { useUi } from "./ui-store";

const ACTIONS = [
  { label: "Assign work to Riavelon", icon: KanbanSquare, action: "assign" as const },
  { label: "New post", icon: PenSquare, href: "/posts/new" },
  { label: "New design", icon: Palette, href: "/studio?new=1" },
  { label: "New video", icon: Clapperboard, href: "/videos?new=1" },
  { label: "Upload assets", icon: Upload, href: "/assets?upload=1" },
  { label: "Add a responsibility", icon: Repeat, href: "/responsibilities?new=1" },
];

export function CommandPalette() {
  const router = useRouter();
  const open = useUi((s) => s.paletteOpen);
  const setOpen = useUi((s) => s.setPaletteOpen);
  const openAssign = useUi((s) => s.setAssignOpen);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(!useUi.getState().paletteOpen);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen]);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  const itemClass = "flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-fg-muted data-[selected=true]:bg-surface-hover data-[selected=true]:text-fg [&_svg]:size-4 [&_svg]:text-fg-subtle";

  return (
    <D.Root open={open} onOpenChange={setOpen}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <D.Content className="glass-strong fixed top-[18%] left-1/2 z-[71] w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.98]">
          <D.Title className="sr-only">Command palette</D.Title>
          <D.Description className="sr-only">Jump anywhere or start something new</D.Description>
          <Command loop>
            <div className="flex items-center gap-3 border-b border-border px-4">
              <Search className="size-4 text-fg-subtle" />
              <Command.Input value={query} onValueChange={setQuery} placeholder="Jump to a page or start something…" className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-fg-subtle" />
              <Kbd>ESC</Kbd>
            </div>
            <Command.List className="max-h-[380px] overflow-y-auto p-2">
              <Command.Empty className="px-3 py-6 text-center text-sm text-fg-muted">Nothing matches that.</Command.Empty>
              <Command.Group heading="Actions" className="[&_[cmdk-group-heading]]:label-mono [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2">
                {ACTIONS.map((a) => (
                  <Command.Item
                    key={a.label}
                    onSelect={() => {
                      if (a.action === "assign") {
                        setOpen(false);
                        openAssign(true);
                      } else if (a.href) go(a.href);
                    }}
                    className={itemClass}
                  >
                    <a.icon />
                    {a.label}
                  </Command.Item>
                ))}
              </Command.Group>
              <Command.Group heading="Go to" className="[&_[cmdk-group-heading]]:label-mono [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2">
                {[...NAV_GROUPS.flatMap((g) => g.items), SETTINGS_ITEM].map((item) => (
                  <Command.Item key={item.href} onSelect={() => go(item.href)} className={itemClass}>
                    <item.icon />
                    {item.label}
                  </Command.Item>
                ))}
              </Command.Group>
            </Command.List>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
