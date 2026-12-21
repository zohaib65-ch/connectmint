"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { InitialsAvatar } from "@/components/shared/media/InitialsAvatar";
import { BrandLogo } from "./BrandLogo";
import { CampLogoTile } from "./CampLogoTile";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import type { Workspace } from "@/lib/api/domains/businesses/types";
import { activeHref, navIcons, type CampSummary, type NavItem, type NavModel } from "./nav";

function NavList({ items, active }: { items: NavItem[]; active?: string }) {
  return (
    <SidebarMenu>
      {items.map((item) => {
        const Icon = navIcons[item.icon];
        return (
          <SidebarMenuItem key={item.href}>
            <SidebarMenuButton
              isActive={item.href === active}
              tooltip={item.label}
              render={<Link href={item.href} aria-current={item.href === active ? "page" : undefined} />}
              className="relative h-10 rounded-full px-3 transition-colors outline-none focus-visible:ring-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&:focus:not(:focus-visible)]:outline-none data-[active=true]:bg-sidebar-accent data-[active=true]:shadow-sm data-[active=true]:before:absolute data-[active=true]:before:inset-y-2 data-[active=true]:before:start-1 data-[active=true]:before:w-1 data-[active=true]:before:rounded-full data-[active=true]:before:bg-highlight group-data-[collapsible=icon]:data-[active=true]:before:hidden data-[active=true]:font-semibold data-[active=true]:text-sidebar-accent-foreground data-[active=true]:[&_svg]:text-sidebar-accent-foreground"
            >
              <Icon aria-hidden />
              <span>{item.label}</span>
            </SidebarMenuButton>
            {item.badge ? (
              <SidebarMenuBadge className="tabular rounded-full bg-highlight px-1.5 font-semibold text-foreground peer-hover/menu-button:text-foreground peer-data-[active=true]/menu-button:text-foreground">
                {item.badge > 99 ? "99+" : item.badge}
              </SidebarMenuBadge>
            ) : null}
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}

export function AppSidebar({
  nav,
  camp,
  workspaces,
  user,
  accountHref,
}: {
  nav: NavModel;
  camp: CampSummary;
  /** camp.id plus every workspace of the one identity, for the shared switcher. */
  workspaces: { campId: string; list: Workspace[] };
  user: { name: string };
  accountHref: string;
}) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  // Mobile drawer: close after navigating.
  useEffect(() => setOpenMobile(false), [pathname, setOpenMobile]);
  const all = [...nav.primary, ...nav.tools.flatMap((g) => g.items)];
  const active = activeHref(all, pathname);
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="relative z-10 shrink-0 bg-sidebar">
        <Link
          href="/communities"
          aria-label="CollabMint, all communities"
          className="flex items-center border-b border-sidebar-border px-2 pt-1 pb-3 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
        >
          <BrandLogo className="h-9 group-data-[collapsible=icon]:hidden" />
          <BrandLogo variant="icon" className="hidden size-7 group-data-[collapsible=icon]:block" />
        </Link>
        <WorkspaceSwitcher variant="sidebar" current={{ id: workspaces.campId, name: camp.name }} workspaces={workspaces.list} detail="Switch workspace" mark={<CampLogoTile camp={camp} size="sm" />} />
      </SidebarHeader>
      <SidebarContent className="overscroll-contain pt-1">
        <SidebarGroup>
          <SidebarGroupContent>
            <NavList items={nav.primary} active={active} />
          </SidebarGroupContent>
        </SidebarGroup>
        {nav.tools.map((group) => (
          <SidebarGroup key={group.group}>
            <SidebarGroupLabel className="text-[11px] font-semibold tracking-wider uppercase">{group.group}</SidebarGroupLabel>
            <SidebarGroupContent>
              <NavList items={group.items} active={active} />
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip={user.name}
              isActive={pathname.startsWith(accountHref)}
              render={<Link href={accountHref} aria-label={`${user.name}, my account`} />}
              className="rounded-card group-data-[collapsible=icon]:!p-0"
            >
              <InitialsAvatar name={user.name} size={32} />
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="truncate font-semibold">{user.name}</span>
                <span className="truncate text-xs text-muted-foreground">My account</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
