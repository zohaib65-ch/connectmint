"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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
} from "@/components/ui/sidebar";
import { CommunitySwitcher } from "./CommunitySwitcher";
import { activeHref, navIcons, type CampSummary, type Membership, type NavItem, type NavModel } from "./nav";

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
              className="h-10 rounded-full px-3 data-[active=true]:bg-sidebar-accent data-[active=true]:font-semibold data-[active=true]:text-sidebar-accent-foreground data-[active=true]:[&_svg]:text-sidebar-accent-foreground"
            >
              <Icon aria-hidden />
              <span>{item.label}</span>
            </SidebarMenuButton>
            {item.badge ? <SidebarMenuBadge className="tabular">{item.badge > 99 ? "99+" : item.badge}</SidebarMenuBadge> : null}
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}

export function AppSidebar({ nav, camp, memberships }: { nav: NavModel; camp: CampSummary; memberships: Membership[] }) {
  const pathname = usePathname();
  const all = [...nav.primary, ...nav.tools.flatMap((g) => g.items)];
  const active = activeHref(all, pathname);
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <CommunitySwitcher current={camp} memberships={memberships} />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <NavList items={nav.primary} active={active} />
          </SidebarGroupContent>
        </SidebarGroup>
        {nav.tools.map((group) => (
          <SidebarGroup key={group.group}>
            <SidebarGroupLabel>{group.group}</SidebarGroupLabel>
            <SidebarGroupContent>
              <NavList items={group.items} active={active} />
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter />
      <SidebarRail />
    </Sidebar>
  );
}
