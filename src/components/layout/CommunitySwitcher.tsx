"use client";

import Link from "next/link";
import { CheckIcon, ChevronsUpDownIcon } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
import type { CampSummary, Membership } from "./nav";

function CampMark({ camp }: { camp: CampSummary }) {
  return (
    <Avatar className="size-8 rounded-control after:rounded-control">
      {camp.logoUrl ? <AvatarImage src={camp.logoUrl} alt="" /> : null}
      <AvatarFallback className="rounded-control bg-brand font-heading text-sm font-semibold text-brand-foreground">
        {camp.initials}
      </AvatarFallback>
    </Avatar>
  );
}

/** Lists only the signed-in user's own memberships. */
export function CommunitySwitcher({ current, memberships }: { current: CampSummary; memberships: Membership[] }) {
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger render={<SidebarMenuButton size="lg" className="data-popup-open:bg-sidebar-accent" />}>
            <CampMark camp={current} />
            <span className="grid flex-1 text-left leading-tight">
              <span className="truncate font-heading font-semibold">{current.name}</span>
              <span className="truncate text-xs text-muted-foreground">Switch community</span>
            </span>
            <ChevronsUpDownIcon aria-hidden className="ml-auto size-4 text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-64 rounded-card shadow-popover">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Your communities</DropdownMenuLabel>
              {memberships.map((m) => (
                <DropdownMenuItem key={m.slug} render={<Link href={`/c/${m.slug}`} />} className="gap-2 py-2">
                  <CampMark camp={m} />
                  <span className="grid flex-1 leading-tight">
                    <span className="truncate font-medium">{m.name}</span>
                    <span className="truncate text-xs text-muted-foreground">{m.roleLabel}</span>
                  </span>
                  {m.slug === current.slug ? <CheckIcon aria-label="Current community" className="size-4" /> : null}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem render={<Link href="/communities" />}>All communities</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
