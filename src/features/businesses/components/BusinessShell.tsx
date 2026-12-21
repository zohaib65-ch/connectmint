"use client";

// Standalone BusinessConnect shell (M4): the CollabMint logo, the workspace switcher (camps, households and
// businesses for one identity), the location switcher and business navigation. Sidebar from 1024px; below that a
// scrollable section strip plus the five-item BottomNav.

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useTransition, type ReactNode } from "react";
import { CheckIcon, MapPinIcon } from "lucide-react";
import { AccountMenu } from "@/components/layout/AccountMenu";
import { BottomNav } from "@/components/layout/BottomNav";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { activeHref, navIcons, type NavItem } from "@/components/layout/nav";
import { WorkspaceSwitcher } from "@/components/layout/WorkspaceSwitcher";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { Workspace } from "@/lib/api/domains/businesses/types";
import type { DemoAccount } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { switchLocationAction } from "../actions";

export type ShellLocation = { id: string; name: string; paused: boolean };

/** Narrows every screen to one location; "All locations" shows every location the viewer works at. */
export function LocationSwitcher({ businessId, locations, current }: { businessId: string; locations: ShellLocation[]; current: string | null }) {
  const router = useRouter();
  const online = useOnline();
  const [pending, start] = useTransition();
  if (locations.length < 2) return null;
  const label = locations.find((l) => l.id === current)?.name ?? "All locations";
  const pick = (id: string) =>
    start(async () => {
      if (!online) {
        toast.add({ title: "You're offline. Connect to switch location.", type: "error" });
        return;
      }
      await switchLocationAction(businessId, id);
      router.refresh();
    });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" className="h-11 gap-2 px-2 sm:px-3" aria-busy={pending} />}>
        <MapPinIcon aria-hidden className="size-4 text-primary" />
        <span className="sr-only sm:not-sr-only sm:max-w-[9rem] sm:truncate">{label}</span>
        <span className="sr-only">, switch location</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56 shadow-popover">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Location</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => pick("all")} disabled={pending}>
            <span className="flex-1">All locations</span>
            {current === null ? <CheckIcon aria-label="Selected" className="size-4" /> : null}
          </DropdownMenuItem>
          {locations.map((l) => (
            <DropdownMenuItem key={l.id} onClick={() => pick(l.id)} disabled={pending}>
              <span className="flex-1">{l.name}</span>
              {l.paused ? <Badge variant="outline">Paused</Badge> : null}
              {current === l.id ? <CheckIcon aria-label="Selected" className="size-4" /> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function BusinessShell({
  business,
  workspaces,
  locations,
  location,
  nav,
  mobileNav,
  user,
  demoAccounts,
  banner,
  children,
}: {
  business: { id: string; slug: string; name: string; planLabel: string; roleLabel: string };
  workspaces: Workspace[];
  locations: ShellLocation[];
  location: string | null;
  nav: NavItem[];
  mobileNav: NavItem[];
  user: { name: string; email: string };
  demoAccounts: DemoAccount[] | null;
  banner?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const active = activeHref(nav, pathname);
  const base = `/business/${business.slug}`;
  return (
    <div className="min-h-svh bg-background">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-card focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-card px-4 md:gap-3 md:px-6">
        <Link href={base} className="shrink-0" aria-label="BusinessConnect overview">
          <BrandLogo variant="icon" className="md:hidden" />
          <BrandLogo className="hidden h-9 md:block" />
        </Link>
        <span className="hidden text-sm font-medium text-primary xl:inline">BusinessConnect</span>
        <div className="min-w-0 flex-1">
          <WorkspaceSwitcher current={{ id: business.id, name: business.name }} workspaces={workspaces} detail={`${business.planLabel} · ${business.roleLabel}`} />
        </div>
        <LocationSwitcher businessId={business.id} locations={locations} current={location} />
        <AccountMenu
          initials={user.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("")}
          name={user.name}
          email={user.email}
          accountHref="/business"
          currentEmail={user.email}
          demoAccounts={demoAccounts}
        />
      </header>
      <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav aria-label="BusinessConnect" className="sticky top-16 hidden h-[calc(100svh-4rem)] overflow-y-auto border-r bg-card p-3 lg:block">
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
                    <span className="flex-1">{item.label}</span>
                    {item.badge ? (
                      <Badge variant="secondary" className="h-5 rounded-full px-1.5 text-xs">
                        {item.badge}
                        <span className="sr-only"> unread</span>
                      </Badge>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <main id="main" tabIndex={-1} className="min-w-0">
          <nav aria-label="All BusinessConnect sections" className="overflow-x-auto border-b bg-card lg:hidden">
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
