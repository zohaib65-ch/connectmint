"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { navIcons, type NavItem } from "./nav";

/** ⌘K / Ctrl+K. Pages are role-filtered by the nav model; people, events and guide results join in Phase 2. */
export function CommandSearch({ open, onOpenChange, pages }: { open: boolean; onOpenChange: (open: boolean) => void; pages: NavItem[] }) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Search" description="Search pages in this community">
      <Command>
        <CommandInput placeholder="Search pages" />
        <CommandList>
          <CommandEmpty>No pages match. Try a shorter word.</CommandEmpty>
          <CommandGroup heading="Pages">
            {pages.map((page) => {
              const Icon = navIcons[page.icon];
              return (
                <CommandItem
                  key={page.href}
                  value={page.label}
                  onSelect={() => {
                    onOpenChange(false);
                    router.push(page.href);
                  }}
                >
                  <Icon aria-hidden />
                  {page.label}
                </CommandItem>
              );
            })}
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
