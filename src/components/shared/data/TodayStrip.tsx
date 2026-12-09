"use client";

// Signature element (docs/design-system.md § Today strip): the user's day as time cards.
// Desktop: one row of cards that scrolls sideways with snap, arrow buttons and edge fades. Phones: a vertical timeline.

import Link from "next/link";
import {
  ArrowRightIcon,
  BusFrontIcon,
  CalendarCheckIcon,
  CalendarDaysIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardCheckIcon,
  ListTodoIcon,
  SunIcon,
  UsersRoundIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatInZone } from "@/lib/format/date";
import { cn } from "@/lib/utils";
import { StatusBadge } from "../display/StatusBadge";
import type { StatusKey } from "../display/status";

export type TodayItemKind = "bus" | "duty" | "event" | "meeting" | "booking" | "maintenance" | "task";

export type TodayItem = {
  id: string;
  kind: TodayItemKind;
  title: string;
  start: string;
  end: string;
  href: string;
  /** The place, shown on its own line. */
  subtitle?: string;
  liveStatus?: StatusKey;
};

const kindStyle: Record<TodayItemKind, { icon: LucideIcon; label: string }> = {
  bus: { icon: BusFrontIcon, label: "Bus ride" },
  duty: { icon: ClipboardCheckIcon, label: "Duty shift" },
  event: { icon: CalendarDaysIcon, label: "Event" },
  meeting: { icon: UsersRoundIcon, label: "Meeting" },
  booking: { icon: CalendarCheckIcon, label: "Booking" },
  maintenance: { icon: WrenchIcon, label: "Maintenance visit" },
  task: { icon: ListTodoIcon, label: "Task" },
};

type Phase = "past" | "now" | "next" | "later";

type Row = TodayItem & { phase: Phase };

export type TodayStripProps = { items: TodayItem[]; timeZone: string; now: string; calendarHref: string; eventsHref: string };

/** Past items fade, the running one is gold, the first upcoming one is purple. */
function withPhases(items: TodayItem[], now: string): Row[] {
  const t = Date.parse(now);
  const sorted = [...items].sort((a, b) => a.start.localeCompare(b.start));
  const nextId = sorted.find((i) => Date.parse(i.start) > t)?.id;
  return sorted.map((i) => ({
    ...i,
    phase: Date.parse(i.end) <= t ? "past" : Date.parse(i.start) <= t ? "now" : i.id === nextId ? "next" : "later",
  }));
}

function TimeChip({ item, timeZone }: { item: TodayItem; timeZone: string }) {
  return (
    <span className="inline-flex rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-foreground tabular">
      {formatInZone(item.start, "time", timeZone)}–{formatInZone(item.end, "time", timeZone)}
    </span>
  );
}

function KindIcon({ kind }: { kind: TodayItemKind }) {
  const Icon = kindStyle[kind].icon;
  return (
    <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
      <Icon className="size-5" />
    </span>
  );
}

function LiveBadge({ item }: { item: Row }) {
  if (!item.liveStatus || item.phase === "past") return null;
  // Keyed on the status so a change re-runs the fade; tw-animate respects reduced motion via motion-safe.
  return (
    <span key={item.liveStatus} className="motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:duration-300">
      <StatusBadge status={item.liveStatus} size="sm" />
    </span>
  );
}

/** One item of the day. `layout="card"` for the desktop row, `"row"` for the phone timeline. */
function TimelineItem({ item, timeZone, layout }: { item: Row; timeZone: string; layout: "card" | "row" }) {
  const label = kindStyle[item.kind].label;
  return (
    <Link
      href={item.href}
      data-phase={item.phase}
      aria-current={item.phase === "now" ? "time" : undefined}
      className={cn(
        "group flex rounded-2xl border bg-card shadow-card outline-none transition-[box-shadow,opacity,border-color] duration-[var(--motion-base)] hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50",
        layout === "card" ? "h-full w-full flex-col gap-3 p-4" : "items-start gap-3 p-3",
        item.phase === "past" && "opacity-80 hover:opacity-100",
        item.phase === "next" && "border-primary ring-1 ring-primary",
        item.phase === "now" && "border-highlight ring-2 ring-highlight",
      )}
    >
      {layout === "card" ? (
        <span className="flex items-center justify-between gap-2">
          <TimeChip item={item} timeZone={timeZone} />
          <KindIcon kind={item.kind} />
        </span>
      ) : (
        <KindIcon kind={item.kind} />
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="sr-only">{label}: </span>
        <span className="line-clamp-2 font-medium leading-snug">{item.title}</span>
        {item.subtitle ? <span className="truncate text-sm text-muted-foreground">{item.subtitle}</span> : null}
        {layout === "row" ? (
          <span className="sr-only">
            {formatInZone(item.start, "time", timeZone)} to {formatInZone(item.end, "time", timeZone)}
          </span>
        ) : null}
      </span>
      <span className={cn("flex flex-wrap items-center gap-1.5", layout === "card" ? "mt-auto" : "shrink-0")}>
        {item.phase === "now" ? <Badge className="bg-highlight text-foreground">Now</Badge> : null}
        {item.phase === "next" ? <Badge>Next</Badge> : null}
        <LiveBadge item={item} />
      </span>
    </Link>
  );
}

export function TodayStrip({ items, timeZone, now, calendarHref, eventsHref }: TodayStripProps) {
  const row = useRef<HTMLOListElement>(null);
  const rows = withPhases(items, now);
  const focusId = (rows.find((r) => r.phase === "now") ?? rows.find((r) => r.phase === "next"))?.id;

  // Bring the running or next item into view in the sideways row without moving the page.
  useEffect(() => {
    const ol = row.current;
    const el = focusId ? ol?.querySelector<HTMLElement>(`[data-id="${CSS.escape(focusId)}"]`) : null;
    if (ol && el) ol.scrollLeft = Math.max(0, el.offsetLeft - ol.offsetLeft - 16);
  }, [focusId]);

  // Which ends still have hidden cards (drives the arrows and fades).
  const [edges, setEdges] = useState({ start: false, end: false });
  const measure = useCallback(() => {
    const ol = row.current;
    if (!ol) return;
    setEdges({ start: ol.scrollLeft > 4, end: ol.scrollLeft + ol.clientWidth < ol.scrollWidth - 4 });
  }, []);
  useEffect(() => {
    const ol = row.current;
    if (!ol) return;
    const ro = new ResizeObserver(measure);
    ro.observe(ol);
    return () => ro.disconnect();
  }, [measure]);
  const scrollBy = (dir: 1 | -1) => row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.8, behavior: "smooth" });
  const arrow = (dir: 1 | -1, show: boolean) => (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-label={dir === 1 ? "Show later items" : "Show earlier items"}
      onClick={() => scrollBy(dir)}
      className={cn(
        "absolute top-1/2 z-10 size-10 -translate-y-1/2 rounded-full bg-card text-primary shadow-card transition-opacity hover:bg-accent",
        dir === 1 ? "end-1" : "start-1",
        show ? "opacity-100" : "pointer-events-none opacity-0",
      )}
      tabIndex={show ? 0 : -1}
    >
      {dir === 1 ? <ChevronRightIcon aria-hidden className="size-5" /> : <ChevronLeftIcon aria-hidden className="size-5" />}
    </Button>
  );

  const header = (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <div className="flex items-baseline gap-2">
        <h2 id="today-heading" className="text-lg">
          Today
        </h2>
        <span className="text-sm text-muted-foreground tabular">{formatInZone(now, "date", timeZone)}</span>
      </div>
      <Link
        href={calendarHref}
        className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        View calendar <ArrowRightIcon aria-hidden className="size-4" />
      </Link>
    </div>
  );

  if (rows.length === 0) {
    return (
      <section aria-labelledby="today-heading" className="flex flex-col gap-4 rounded-card border bg-card p-4 shadow-card">
        {header}
        <div className="flex flex-col items-center gap-2 py-6 text-center">
          <span aria-hidden className="flex size-12 items-center justify-center rounded-full bg-accent text-highlight">
            <SunIcon className="size-6" />
          </span>
          <p className="font-medium">Nothing scheduled today</p>
          <p className="text-sm text-muted-foreground">Enjoy the free time, or see what&apos;s coming up.</p>
          <ButtonLink variant="outline" size="sm" href={eventsHref} className="mt-1">
            Browse events
          </ButtonLink>
        </div>
      </section>
    );
  }

  const nowPill = (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-highlight px-2.5 py-0.5 text-xs font-semibold text-foreground tabular">
      <span aria-hidden className="size-1.5 rounded-full bg-foreground" />
      Now {formatInZone(now, "time", timeZone)}
    </span>
  );

  return (
    <section
      aria-labelledby="today-heading"
      className="flex min-w-0 flex-col gap-3 overflow-hidden rounded-card border bg-card p-4 shadow-card"
    >
      {header}

      {/* Desktop and tablet: a row of time cards with snap. */}
      <div className="hidden min-w-0 flex-col gap-2 md:flex">
        <div>{nowPill}</div>
        <div className="relative min-w-0">
          <ol
            ref={row}
            aria-label="Your day"
            onScroll={measure}
            className={cn(
              "flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pt-1 pb-2 [scrollbar-width:none] motion-safe:scroll-smooth [&::-webkit-scrollbar]:hidden",
              edges.start && edges.end
                ? "mask-x-from-90% mask-x-to-100%"
                : edges.end
                  ? "mask-r-from-90% mask-r-to-100%"
                  : edges.start
                    ? "mask-l-from-90% mask-l-to-100%"
                    : "",
            )}
          >
            {rows.map((item) => (
              <li key={item.id} data-id={item.id} className="w-64 shrink-0 snap-start">
                <TimelineItem item={item} timeZone={timeZone} layout="card" />
              </li>
            ))}
          </ol>
          {arrow(-1, edges.start)}
          {arrow(1, edges.end)}
        </div>
      </div>

      {/* Phones: vertical timeline, times on the left, a lavender line with dots. */}
      <ol aria-label="Your day" className="flex flex-col md:hidden">
        {rows.map((item, index) => {
          const showNow = item.phase === "now" || (item.phase === "next" && !rows.some((r) => r.phase === "now"));
          return (
            <li key={item.id} className="flex flex-col">
              {showNow ? <div className="mb-2 ml-[4.25rem]">{nowPill}</div> : null}
              <div className="grid grid-cols-[3.25rem_1rem_1fr] gap-x-2">
                <span
                  aria-hidden
                  className={cn(
                    "pt-3 text-right text-xs font-medium tabular",
                    item.phase === "past" ? "text-muted-foreground" : "text-foreground",
                  )}
                >
                  {formatInZone(item.start, "time", timeZone)}
                </span>
                <span aria-hidden className="relative flex justify-center">
                  <span
                    className={cn(
                      "absolute inset-x-0 mx-auto w-0.5 bg-accent",
                      index === 0 ? "top-4" : "top-0",
                      index === rows.length - 1 ? "h-4" : "bottom-0",
                    )}
                  />
                  <span
                    className={cn(
                      "relative mt-3.5 size-3 rounded-full border-2 border-card",
                      item.phase === "now"
                        ? "bg-highlight ring-2 ring-highlight/40"
                        : item.phase === "next"
                          ? "bg-primary"
                          : "bg-secondary",
                    )}
                  />
                </span>
                <div className="pb-3">
                  <TimelineItem item={item} timeZone={timeZone} layout="row" />
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
