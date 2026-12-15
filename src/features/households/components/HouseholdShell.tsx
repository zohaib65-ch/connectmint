"use client";

// Standalone HomeConnect shell (M3): the CollabMint logo, a household switcher and HomeConnect navigation. No camp
// chrome: a household that isn't in any camp uses this shell for everything. Sidebar from 1024px; below that a
// scrollable section strip plus the BottomNav.

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { CheckIcon, ChevronsUpDownIcon, HousePlusIcon, LayoutListIcon } from "lucide-react";
import { AccountMenu } from "@/components/layout/AccountMenu";
import { BottomNav } from "@/components/layout/BottomNav";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { activeHref, navIcons, type NavItem } from "@/components/layout/nav";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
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
import type { DemoAccount } from "@/lib/api/types";
import { cn } from "@/lib/utils";

export type ShellHousehold = { id: string; slug: string; name: string; planLabel: string; roleLabel: string };

/** `staff`: the Staff workspace (M3 Batch 4) switches between the households the person works for. */
export function HouseholdSwitcher({ current, households, staff = false }: { current: ShellHousehold; households: ShellHousehold[]; staff?: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" className="h-11 max-w-[16rem] justify-between gap-2" />}>
        <span className="grid min-w-0 text-left leading-tight">
          <span className="truncate font-medium">{current.name}</span>
          <span className="truncate text-xs text-muted-foreground">
            {current.planLabel} · {current.roleLabel}
          </span>
        </span>
        <ChevronsUpDownIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-64 shadow-popover">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{staff ? "Households you work for" : "Your households"}</DropdownMenuLabel>
          {households.map((h) => (
            <DropdownMenuItem key={h.id} render={<Link href={staff ? `/homeconnect/work/${h.slug}` : `/homeconnect/${h.slug}`} />}>
              <span className="grid flex-1 leading-tight">
                <span className="font-medium">{h.name}</span>
                <span className="text-xs text-muted-foreground">
                  {h.planLabel} · {h.roleLabel}
                </span>
              </span>
              {h.id === current.id ? <CheckIcon aria-label="Current household" className="size-4" /> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {staff ? null : (
          <DropdownMenuItem render={<Link href="/homeconnect/new" />}>
            <HousePlusIcon aria-hidden />
            Create a household
          </DropdownMenuItem>
        )}
        <DropdownMenuItem render={<Link href="/homeconnect" />}>
          <LayoutListIcon aria-hidden />
          {staff ? "All my households and work" : "All households"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function HouseholdShell({
  current,
  households,
  nav,
  mobileNav,
  user,
  demoAccounts,
  banner,
  staff = false,
  children,
}: {
  staff?: boolean;
  current: ShellHousehold;
  households: ShellHousehold[];
  nav: NavItem[];
  mobileNav: NavItem[];
  user: { name: string; email: string };
  demoAccounts: DemoAccount[] | null;
  banner?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const active = activeHref(nav, pathname);
  return (
    <div className="min-h-svh bg-background">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-card focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-card px-4 md:px-6">
        <Link href={staff ? `/homeconnect/work/${current.slug}` : `/homeconnect/${current.slug}`} className="shrink-0" aria-label={staff ? "Staff workspace, today" : "HomeConnect overview"}>
          <BrandLogo variant="icon" className="md:hidden" />
          <BrandLogo className="hidden h-9 md:block" />
        </Link>
        <span className="hidden text-sm font-medium text-primary sm:inline">{staff ? "Staff workspace" : "HomeConnect"}</span>
        <div className="min-w-0 flex-1">
          <HouseholdSwitcher current={current} households={households} staff={staff} />
        </div>
        <AccountMenu initials={user.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("")} name={user.name} email={user.email} accountHref="/homeconnect" currentEmail={user.email} demoAccounts={demoAccounts} />
      </header>
      <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav aria-label={staff ? "Staff workspace" : "HomeConnect"} className="sticky top-16 hidden h-[calc(100svh-4rem)] border-r bg-card p-3 lg:block">
          <ul className="space-y-1">
            {nav.map((item) => {
              const Icon = navIcons[item.icon];
              const isActive = item.href === active;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-control px-3 text-sm font-medium transition-colors",
                      isActive ? "bg-secondary text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <Icon aria-hidden className="size-4" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <main id="main" tabIndex={-1} className="min-w-0">
          {/* Below 1024px every section is one swipe away here; the bottom bar keeps the five most used. */}
          <nav aria-label="All HomeConnect sections" className="overflow-x-auto border-b bg-card lg:hidden">
            <ul className="flex w-max gap-1 px-4 py-2">
              {nav.map((item) => {
                const isActive = item.href === active;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={cn("inline-flex min-h-11 items-center rounded-control px-3 text-sm whitespace-nowrap", isActive ? "bg-secondary font-medium text-primary" : "text-muted-foreground hover:bg-muted")}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <OfflineBanner />
          {banner}
          <div className="w-full px-4 pb-24 pt-6 md:px-6 lg:px-8 lg:pb-10">{children}</div>
        </main>
      </div>
      <BottomNav items={mobileNav} />
    </div>
  );
}
