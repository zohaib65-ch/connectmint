"use client";

// One identity, many workspaces (M4): camps, households and businesses the signed-in person belongs to. Each entry
// opens that workspace with its own role and data; nothing is shared between them. Lists only the person's own
// workspaces (GET /me/workspaces). The one switcher for every shell: the camp sidebar (`variant="sidebar"`), the
// HomeConnect and Staff workspace header and the BusinessConnect header.

import Link from "next/link";
import type { ReactNode } from "react";
import { BriefcaseBusinessIcon, CheckIcon, ChevronsUpDownIcon, HouseIcon, HousePlusIcon, LayoutGridIcon, PlusIcon, UsersRoundIcon, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import type { Workspace } from "@/lib/api/domains/businesses/types";

const groups: { kind: Workspace["kind"]; label: string; icon: LucideIcon }[] = [
  { kind: "business", label: "Businesses", icon: BriefcaseBusinessIcon },
  { kind: "household", label: "Households", icon: HouseIcon },
  { kind: "camp", label: "Communities", icon: UsersRoundIcon },
];

export function WorkspaceSwitcher({
  current,
  workspaces,
  detail,
  variant = "header",
  mark,
}: {
  current: { id: string; name: string };
  workspaces: Workspace[];
  detail: string;
  /** "sidebar": inside the camp sidebar, with the camp's logo tile as `mark`. */
  variant?: "header" | "sidebar";
  mark?: ReactNode;
}) {
  const label = (
    <span className="grid min-w-0 flex-1 text-left leading-tight">
      <span className={variant === "sidebar" ? "truncate font-heading font-semibold" : "truncate font-medium"}>{current.name}</span>
      <span className="truncate text-xs text-muted-foreground">{detail}</span>
    </span>
  );
  const menu = (
    <DropdownMenuContent align="start" className="max-h-[70svh] min-w-72 overflow-y-auto rounded-card shadow-popover">
      {groups.map((g) => {
        const items = workspaces.filter((w) => w.kind === g.kind);
        if (!items.length) return null;
        return (
          <DropdownMenuGroup key={g.kind}>
            <DropdownMenuLabel>{g.label}</DropdownMenuLabel>
            {items.map((w) => (
              <DropdownMenuItem key={`${w.kind}-${w.id}`} render={<Link href={w.href} />} className="gap-2 py-2">
                <g.icon aria-hidden className="size-4 text-muted-foreground" />
                <span className="grid flex-1 leading-tight">
                  <span className="truncate font-medium">{w.name}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {w.roleLabel} · {w.detail}
                  </span>
                </span>
                {w.id === current.id ? <CheckIcon aria-label="Current workspace" className="size-4" /> : null}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        );
      })}
      <DropdownMenuSeparator />
      <DropdownMenuItem render={<Link href="/homeconnect/new" />}>
        <HousePlusIcon aria-hidden />
        Create a household
      </DropdownMenuItem>
      <DropdownMenuItem render={<Link href="/business/new" />}>
        <PlusIcon aria-hidden />
        Create a business
      </DropdownMenuItem>
      <DropdownMenuItem render={<Link href="/business" />}>
        <LayoutGridIcon aria-hidden />
        All workspaces
      </DropdownMenuItem>
    </DropdownMenuContent>
  );
  if (variant === "sidebar") {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger render={<SidebarMenuButton size="lg" className="data-popup-open:bg-sidebar-accent" />}>
              {mark}
              {label}
              <span className="sr-only">Switch workspace</span>
              <ChevronsUpDownIcon aria-hidden className="ml-auto size-4 text-muted-foreground" />
            </DropdownMenuTrigger>
            {menu}
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" className="h-11 max-w-[16rem] justify-between gap-2" />}>
        {label}
        <span className="sr-only">Switch workspace</span>
        <ChevronsUpDownIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      {menu}
    </DropdownMenu>
  );
}
