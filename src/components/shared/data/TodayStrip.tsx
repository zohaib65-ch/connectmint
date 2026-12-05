"use client";

// Signature element (docs/design-system.md § Today strip): a horizontal timeline of the user's day.

import Link from "next/link";
import { BusFrontIcon, CalendarDaysIcon, ClipboardCheckIcon, UsersRoundIcon, WrenchIcon, type LucideIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { formatInZone, minutesInZone } from "@/lib/format/date";
import { cn } from "@/lib/utils";
import { StatusBadge } from "../display/StatusBadge";
import type { StatusKey } from "../display/status";

export type TodayItemKind = "bus" | "duty" | "event" | "meeting" | "maintenance";

export type TodayItem = {
  id: string;
  kind: TodayItemKind;
  title: string;
  start: string;
  end: string;
  href: string;
  subtitle?: string;
  liveStatus?: StatusKey;
};

const kindStyle: Record<TodayItemKind, { icon: LucideIcon; stripe: string; label: string }> = {
  bus: { icon: BusFrontIcon, stripe: "before:bg-brand", label: "Bus ride" },
  duty: { icon: ClipboardCheckIcon, stripe: "before:bg-primary", label: "Duty shift" },
  event: { icon: CalendarDaysIcon, stripe: "before:bg-info", label: "Event" },
  meeting: { icon: UsersRoundIcon, stripe: "before:bg-foreground", label: "Meeting" },
  maintenance: { icon: WrenchIcon, stripe: "before:bg-control-border", label: "Maintenance visit" },
};

const DAY_START = 6 * 60;
const DAY_END = 22 * 60;
const PX_PER_MIN = 2.4;
const MIN_WIDTH = 176;

export type TodayStripProps = { items: TodayItem[]; timeZone: string; now: string; calendarHref: string; eventsHref: string };

export function TodayStrip({ items, timeZone, now, calendarHref, eventsHref }: TodayStripProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const nowMin = Math.min(Math.max(minutesInZone(now, timeZone), DAY_START), DAY_END);
  const nowX = (nowMin - DAY_START) * PX_PER_MIN;
  const width = (DAY_END - DAY_START) * PX_PER_MIN;

  useEffect(() => {
    const el = viewport.current?.querySelector<HTMLElement>("[data-slot=scroll-area-viewport]");
    if (el) el.scrollLeft = Math.max(0, nowX - el.clientWidth / 3);
  }, [nowX]);

  if (items.length === 0) {
    return (
      <section aria-labelledby="today-heading" className="rounded-card border bg-card p-4 shadow-card">
        <h2 id="today-heading" className="text-base">
          Today
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">Nothing scheduled today.</p>
        <div className="mt-3 flex gap-2">
          <ButtonLink variant="outline" size="sm" href={calendarHref}>
            Open calendar
          </ButtonLink>
          <ButtonLink variant="ghost" size="sm" href={eventsHref}>
            Browse events
          </ButtonLink>
        </div>
      </section>
    );
  }

  const sorted = [...items].sort((a, b) => a.start.localeCompare(b.start));
  const hours = Array.from({ length: (DAY_END - DAY_START) / 60 + 1 }, (_, i) => DAY_START / 60 + i);

  return (
    <section aria-labelledby="today-heading" className="rounded-card border bg-card shadow-card">
      <div className="flex items-baseline justify-between px-4 pt-4">
        <h2 id="today-heading" className="text-base">
          Today
        </h2>
        <span className="text-sm text-muted-foreground tabular">{formatInZone(now, "date", timeZone)}</span>
      </div>
      <ScrollArea ref={viewport} className="w-full">
        <div className="relative px-4 pb-4 pt-3" style={{ width: width + 32 }}>
          <div aria-hidden className="relative h-5 text-xs text-muted-foreground tabular">
            {hours
              .filter((h) => Math.abs(h * 60 - nowMin) > 25)
              .map((h) => (
                <span
                  key={h}
                  // First and last labels sit inside the rail so they are never half cut off.
                  className={cn("absolute", h * 60 === DAY_START ? "" : h * 60 === DAY_END ? "-translate-x-full" : "-translate-x-1/2")}
                  style={{ left: (h * 60 - DAY_START) * PX_PER_MIN }}
                >
                  {String(h).padStart(2, "0")}:00
                </span>
              ))}
          </div>
          <ol className="relative mt-2 h-[88px]" aria-label="Your day">
            {sorted.map((item, index) => {
              const start = Math.max(minutesInZone(item.start, timeZone), DAY_START);
              const end = Math.min(minutesInZone(item.end, timeZone), DAY_END);
              const past = minutesInZone(item.end, timeZone) < minutesInZone(now, timeZone);
              const style = kindStyle[item.kind];
              const Icon = style.icon;
              return (
                <li
                  key={item.id}
                  className="absolute"
                  style={{
                    left: (start - DAY_START) * PX_PER_MIN,
                    width: Math.max((end - start) * PX_PER_MIN, MIN_WIDTH),
                    top: index % 2 === 0 ? 0 : 46,
                  }}
                >
                  <Link
                    href={item.href}
                    className={cn(
                      "relative flex h-[42px] items-center gap-2 overflow-hidden rounded-card border bg-card pl-3 pr-2 text-sm transition-colors duration-[var(--motion-fast)] hover:bg-muted",
                      "before:absolute before:inset-y-0 before:left-0 before:w-1",
                      style.stripe,
                      past && "border-dashed bg-muted text-muted-foreground",
                    )}
                  >
                    <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="sr-only">{style.label}: </span>
                      <span className="block truncate font-medium">{item.title}</span>
                      <span className="block truncate text-xs text-muted-foreground tabular">
                        {formatInZone(item.start, "time", timeZone)} to {formatInZone(item.end, "time", timeZone)}
                      </span>
                    </span>
                    {item.liveStatus && !past ? <StatusBadge status={item.liveStatus} size="sm" className="shrink-0" /> : null}
                  </Link>
                </li>
              );
            })}
          </ol>
          <div aria-hidden className="pointer-events-none absolute top-8 bottom-4 w-0.5 bg-foreground" style={{ left: nowX + 16 }}>
            <span
              className={cn(
                "absolute -top-5 rounded-control",
                nowMin - DAY_START < 30 ? "" : DAY_END - nowMin < 30 ? "-translate-x-full" : "-translate-x-1/2",
              )}
            >
              <span className="block rounded-control bg-highlight px-1.5 text-xs font-medium text-foreground tabular">
                {formatInZone(now, "time", timeZone)}
              </span>
            </span>
          </div>
        </div>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </section>
  );
}
