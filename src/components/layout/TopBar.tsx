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

/**
 * On Home the bar is the top of the royal purple welcome band (client design): white logo tile, camp name,
 * "ConnectMint Community" in lavender, and a gold bell (gold on purple is 4.9:1). Everywhere else it is white,
 * and the bell stays ink, because gold on white is only 2.1:1.
 */
export function TopBar({ camp, base, unreadNotifications: serverUnread, searchPages, demoMode, accountSwitcher }: TopBarProps) {
  const pathname = usePathname();
  const onBand = pathname === base || pathname === `${base}/home`;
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
    <header
      data-variant={onBand ? "band" : "default"}
      className={cn(
        "sticky top-0 z-30 flex items-center gap-2 px-4 lg:px-6",
        onBand ? "h-16 bg-primary text-primary-foreground lg:h-[4.5rem]" : "h-14 border-b bg-card/95",
      )}
    >
      <SidebarTrigger
        className={cn("-ml-1 hidden size-10 lg:inline-flex", onBand && "text-primary-foreground hover:bg-white/15 hover:text-primary-foreground")}
        aria-label="Collapse or expand the sidebar"
      />
      {onBand ? (
        <Link href={base} className="flex min-w-0 items-center gap-3 rounded-control">
          <CampLogoTile camp={camp} size="md" className="border-transparent" />
          <span className="grid min-w-0 leading-tight">
            <span className="truncate font-heading text-base font-semibold">{camp.name}</span>
            <span className="truncate text-xs text-brand-muted-foreground">ConnectMint Community</span>
          </span>
        </Link>
      ) : (
        <Link href={base} className="flex items-center gap-2 lg:hidden">
          <CampLogoTile camp={camp} size="sm" />
          <span className="max-w-[9rem] truncate font-heading font-semibold">{camp.name}</span>
        </Link>
      )}
      {demoMode ? (
        <Badge variant="outline" className="ml-1 h-6 rounded-control border-attention bg-attention-soft text-foreground">
          Demo data
        </Badge>
      ) : null}
      <div className={cn("ml-auto flex items-center gap-1", onBand && "[&_[data-slot=avatar]]:ring-2 [&_[data-slot=avatar]]:ring-white/40")}>
        <Button
          variant="outline"
          className={cn(
            "hidden h-10 w-64 justify-start gap-2 text-muted-foreground md:inline-flex",
            onBand && "border-white/30 bg-white/10 text-primary-foreground hover:bg-white/20 hover:text-primary-foreground",
          )}
          onClick={() => setSearchOpen(true)}
        >
          <SearchIcon aria-hidden />
          Search
          <Kbd className="ml-auto">⌘K</Kbd>
        </Button>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className={cn("size-11 md:hidden", onBand && "text-primary-foreground hover:bg-white/15 hover:text-primary-foreground")}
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
                className={cn("relative size-11", onBand && "text-highlight hover:bg-white/15 hover:text-highlight")}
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
