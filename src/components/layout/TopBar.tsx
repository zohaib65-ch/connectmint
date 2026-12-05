"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BellIcon, SearchIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { CampLogoTile } from "./CampLogoTile";
import { CommandSearch } from "./CommandSearch";
import type { CampSummary, NavItem } from "./nav";

export type TopBarProps = {
  camp: CampSummary;
  base: string;
  user: { name: string; initials: string };
  unreadNotifications: number;
  searchPages: NavItem[];
  demoMode?: boolean;
  accountSwitcher?: React.ReactNode;
};

/** Section titles for routes that aren't in the nav model (Explore sections). Nav labels win when they match. */
const sectionTitles: Record<string, string> = {
  account: "My Account",
  admin: "Admin",
  assistant: "Assistant",
  bus: "Bus",
  calendar: "Calendar",
  committees: "Committees",
  coordinator: "Coordinator",
  crew: "Maintenance crew",
  directory: "Directory",
  documents: "Documents",
  events: "Events",
  explore: "Explore",
  facilities: "Facilities",
  feedback: "Feedback",
  finance: "Finance",
  groups: "Groups",
  guide: "Camp guide",
  "home-connect": "Household",
  maintenance: "Maintenance",
  map: "Camp map",
  marketplace: "Marketplace",
  messages: "Messages",
  notices: "Notices",
  notifications: "Notifications",
  rewards: "Rewards",
  school: "School",
  staff: "Staff",
  tickets: "Tickets",
  wall: "Social wall",
};

function pageTitle(pathname: string, base: string, pages: NavItem[]): string {
  const match = pages
    .filter((p) => p.href !== base && (pathname === p.href || pathname.startsWith(`${p.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0];
  if (match) return match.label;
  const segment = pathname.slice(base.length + 1).split("/")[0] ?? "";
  return sectionTitles[segment] ?? "";
}

/**
 * One compact royal purple bar (client design). Desktop: the sidebar already shows the camp, so the bar shows
 * the welcome on Home and the page title elsewhere. Mobile (no sidebar): the camp logo tile and name, with the
 * welcome line on Home, or the page title elsewhere. The bell is gold, which is allowed on purple (4.9:1).
 */
export function TopBar({ camp, base, user, unreadNotifications: serverUnread, searchPages, demoMode, accountSwitcher }: TopBarProps) {
  const pathname = usePathname();
  const onHome = pathname === base || pathname === `${base}/home`;
  const title = onHome ? "" : pageTitle(pathname, base, searchPages);
  const firstName = user.name.split(" ")[0] ?? user.name;
  const welcome = `Welcome home, ${firstName}!`;
  const [searchOpen, setSearchOpen] = useState(false);
  // Live unread count: server value, then user:{id} events and updates from the notification centre.
  const [unreadNotifications, setUnread] = useState(serverUnread);
  const [lastServer, setLastServer] = useState(serverUnread);
  if (serverUnread !== lastServer) {
    setLastServer(serverUnread);
    setUnread(serverUnread);
  }
  useRealtime(
    (t) => t.startsWith("user:"),
    (e) => {
      if (e.type === "notification.created") setUnread((n) => n + 1);
      if (e.type === "notifications.read") setUnread((e.data as { unreadCount: number }).unreadCount);
    },
  );
  useEffect(() => {
    const onUnread = (e: Event) => setUnread((e as CustomEvent<number>).detail);
    window.addEventListener("connectmint:unread", onUnread);
    return () => window.removeEventListener("connectmint:unread", onUnread);
  }, []);
  const onPurple = "text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground";
  return (
    <header
      data-variant={onHome ? "home" : "page"}
      className="sticky top-0 z-30 flex h-16 items-center gap-2 bg-primary px-4 text-primary-foreground lg:h-[4.5rem] lg:px-6"
    >
      <SidebarTrigger className={cn("-ml-1 hidden size-10 lg:inline-flex", onPurple)} aria-label="Collapse or expand the sidebar" />
      {/* Mobile: the camp lockup, because there is no sidebar. */}
      <Link href={base} className="flex min-w-0 items-center gap-2.5 rounded-control lg:hidden">
        <CampLogoTile camp={camp} size={onHome ? "md" : "sm"} className="border-transparent" />
        <span className="grid min-w-0 leading-tight">
          <span className={cn("truncate font-heading font-semibold", onHome ? "text-base" : "text-sm text-brand-muted-foreground")}>{camp.name}</span>
          <span className={cn("truncate", onHome ? "text-xs text-brand-muted-foreground" : "font-heading text-base font-semibold")}>
            {onHome ? welcome : title}
          </span>
        </span>
      </Link>
      {/* Desktop: the welcome on Home, the page title elsewhere. */}
      <div className="hidden min-w-0 leading-tight lg:grid">
        {onHome ? (
          <>
            <span className="truncate font-heading text-lg font-semibold">{welcome}</span>
            <span className="truncate text-sm text-brand-muted-foreground">Stay connected with your community.</span>
          </>
        ) : (
          <span className="truncate font-heading text-lg font-semibold">{title}</span>
        )}
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-1 [&_[data-slot=avatar]]:ring-2 [&_[data-slot=avatar]]:ring-primary-foreground/40">
        <Button
          variant="outline"
          className={cn(
            "hidden h-10 w-56 justify-start gap-2 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20 hover:text-primary-foreground md:inline-flex xl:w-64",
          )}
          onClick={() => setSearchOpen(true)}
        >
          <SearchIcon aria-hidden />
          Search
          <Kbd className="ml-auto bg-primary-foreground/15 text-primary-foreground">⌘K</Kbd>
        </Button>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className={cn("size-11 md:hidden", onPurple)}
                aria-label="Search"
                onClick={() => setSearchOpen(true)}
              />
            }
          >
            <SearchIcon aria-hidden />
          </TooltipTrigger>
          <TooltipContent>Search</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={
              <ButtonLink
                variant="ghost"
                size="icon"
                className="relative size-11 text-highlight hover:bg-primary-foreground/15 hover:text-highlight"
                aria-label={unreadNotifications ? `Notifications, ${unreadNotifications} unread` : "Notifications"}
                href={`${base}/notifications`}
              />
            }
          >
            <BellIcon aria-hidden />
            {unreadNotifications ? (
              <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-primary-foreground tabular">
                {unreadNotifications > 99 ? "99+" : unreadNotifications}
              </span>
            ) : null}
          </TooltipTrigger>
          <TooltipContent>Notifications</TooltipContent>
        </Tooltip>
        {demoMode ? (
          <Badge variant="outline" className="hidden h-6 rounded-full border-primary-foreground/40 bg-primary-foreground/10 px-2 text-xs text-primary-foreground sm:inline-flex">
            Demo data
          </Badge>
        ) : null}
        {accountSwitcher}
      </div>
      <CommandSearch open={searchOpen} onOpenChange={setSearchOpen} pages={searchPages} />
    </header>
  );
}
