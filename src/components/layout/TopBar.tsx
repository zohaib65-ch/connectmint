"use client";

import Link from "next/link";
import { BellIcon, SearchIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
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

export function TopBar({ camp, base, unreadNotifications: serverUnread, searchPages, demoMode, accountSwitcher }: TopBarProps) {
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
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-card/95 px-4 lg:px-6">
      <SidebarTrigger className="-ml-1 hidden size-10 lg:inline-flex" aria-label="Collapse or expand the sidebar" />
      <Link href={base} className="flex items-center gap-2 lg:hidden">
        <span
          aria-hidden
          className="flex size-8 items-center justify-center rounded-control bg-brand font-heading text-sm font-semibold text-brand-foreground"
        >
          {camp.initials}
        </span>
        <span className="max-w-[9rem] truncate font-heading font-semibold">{camp.name}</span>
      </Link>
      {demoMode ? (
        <Badge variant="outline" className="ml-1 h-6 rounded-control border-attention bg-attention-soft text-foreground">
          Demo data
        </Badge>
      ) : null}
      <div className="ml-auto flex items-center gap-1">
        <Button
          variant="outline"
          className="hidden h-10 w-64 justify-start gap-2 text-muted-foreground md:inline-flex"
          onClick={() => setSearchOpen(true)}
        >
          <SearchIcon aria-hidden />
          Search
          <Kbd className="ml-auto">⌘K</Kbd>
        </Button>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button variant="ghost" size="icon" className="size-11 md:hidden" aria-label="Search" onClick={() => setSearchOpen(true)} />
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
                className="relative size-11"
                aria-label={unreadNotifications ? `Notifications, ${unreadNotifications} unread` : "Notifications"}
                href={`${base}/notifications`}
              />
            }
          >
            <BellIcon aria-hidden />
            {unreadNotifications ? (
              <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white tabular">
                {unreadNotifications > 99 ? "99+" : unreadNotifications}
              </span>
            ) : null}
          </TooltipTrigger>
          <TooltipContent>Notifications</TooltipContent>
        </Tooltip>
        {accountSwitcher}
      </div>
      <CommandSearch open={searchOpen} onOpenChange={setSearchOpen} pages={searchPages} />
    </header>
  );
}
