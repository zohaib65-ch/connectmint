// Month, week and agenda renderings of calendar items. The page owns the view switch (URL).

import Link from "next/link";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { formatInZone, localDateInZone, minutesInZone } from "@/lib/format/date";
import { cn } from "@/lib/utils";
import { addDays, groupByDay, monthDays, weekDays, type CalendarItem, type CalendarItemKind } from "./calendar-utils";

export type { CalendarItem, CalendarItemKind } from "./calendar-utils";

export const calendarKindStyle: Record<CalendarItemKind, { stripe: string; label: string }> = {
  event: { stripe: "before:bg-info", label: "Event" },
  meeting: { stripe: "before:bg-foreground", label: "Meeting" },
  school: { stripe: "before:bg-primary", label: "School" },
  holiday: { stripe: "before:bg-success", label: "Holiday" },
  bus: { stripe: "before:bg-brand", label: "Bus ride" },
  booking: { stripe: "before:bg-control-border", label: "Booking" },
  task: { stripe: "before:bg-muted-foreground", label: "Task" },
  work: { stripe: "before:bg-success", label: "Working hours" },
  leave: { stripe: "before:bg-info", label: "Leave" },
  leave_pending: { stripe: "before:bg-attention", label: "Leave requested" },
  shopping: { stripe: "before:bg-highlight", label: "Shopping" },
};

const stripe = "relative overflow-hidden before:absolute before:inset-y-0 before:left-0 before:w-1";
const DAY_START = 6 * 60;
const DAY_END = 22 * 60;
const PX_PER_MIN = 0.8;
const MAX_PER_DAY = 3;

export type CalendarGridProps = {
  view: "month" | "week" | "agenda";
  items: CalendarItem[];
  anchorDate: string;
  timeZone: string;
  weekStartsOn?: number;
  /** Where a day cell links to. Defaults to the agenda for that day. */
  dayHref?: (date: string) => string;
  today?: string;
};

export function CalendarGrid(props: CalendarGridProps) {
  if (props.view === "agenda") return <AgendaView {...props} />;
  if (props.view === "week") return <WeekView {...props} />;
  return <MonthView {...props} />;
}

const defaultDayHref = (date: string) => `?view=agenda&date=${date}`;
const time = (iso: string, tz: string) => formatInZone(iso, "time", tz);

function ItemChip({ item, timeZone, compact }: { item: CalendarItem; timeZone: string; compact?: boolean }) {
  const style = calendarKindStyle[item.kind];
  return (
    <Link
      href={item.href}
      className={cn(
        stripe,
        style.stripe,
        "block rounded-control border bg-card py-0.5 pr-1 pl-2.5 text-xs hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
      )}
    >
      <span className="sr-only">{style.label}: </span>
      {compact ? null : <span className="mr-1 text-muted-foreground tabular">{time(item.start, timeZone)}</span>}
      <span className="truncate font-medium">{item.title}</span>
    </Link>
  );
}

function MonthView({ items, anchorDate, timeZone, weekStartsOn = 1, dayHref = defaultDayHref, today }: CalendarGridProps) {
  const days = monthDays(anchorDate, weekStartsOn);
  const byDay = groupByDay(items, timeZone);
  const month = anchorDate.slice(0, 7);
  return (
    <div
      role="grid"
      aria-label={new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(
        new Date(`${anchorDate}T12:00:00Z`),
      )}
      className="rounded-card border bg-card shadow-card"
    >
      <div role="row" className="grid grid-cols-7 border-b text-xs text-muted-foreground">
        {days.slice(0, 7).map((d) => (
          <div role="columnheader" key={d} className="px-2 py-1.5">
            {formatInZone(d, "date", timeZone).split(" ")[0]}
          </div>
        ))}
      </div>
      {Array.from({ length: days.length / 7 }, (_, w) => (
        <div role="row" key={w} className="grid grid-cols-7 border-b last:border-b-0">
          {days.slice(w * 7, w * 7 + 7).map((d) => {
            const dayItems = byDay.get(d) ?? [];
            const more = dayItems.length - MAX_PER_DAY;
            return (
              <div
                role="gridcell"
                key={d}
                className={cn("min-h-24 border-r p-1 last:border-r-0", d.slice(0, 7) !== month && "bg-muted/50")}
              >
                <Link
                  href={dayHref(d)}
                  aria-label={`${formatInZone(d, "dateLong", timeZone)}, ${dayItems.length} ${dayItems.length === 1 ? "item" : "items"}`}
                  className={cn(
                    "inline-flex size-7 items-center justify-center rounded-control text-xs tabular hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                    d === today && "bg-highlight font-semibold text-foreground hover:bg-highlight/85",
                  )}
                >
                  {Number(d.slice(8))}
                </Link>
                <ul className="mt-1 flex flex-col gap-0.5">
                  {dayItems.slice(0, MAX_PER_DAY).map((item) => (
                    <li key={item.id}>
                      <ItemChip item={item} timeZone={timeZone} compact />
                    </li>
                  ))}
                </ul>
                {more > 0 ? (
                  <Link href={dayHref(d)} className="mt-0.5 block rounded-control px-1 text-xs text-muted-foreground hover:bg-muted">
                    {more} more
                  </Link>
                ) : null}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function WeekView({ items, anchorDate, timeZone, weekStartsOn = 1, dayHref = defaultDayHref, today }: CalendarGridProps) {
  const days = weekDays(anchorDate, weekStartsOn);
  const byDay = groupByDay(items, timeZone);
  const height = (DAY_END - DAY_START) * PX_PER_MIN;
  const hours = Array.from({ length: (DAY_END - DAY_START) / 60 }, (_, i) => DAY_START / 60 + i);
  return (
    <ScrollArea className="w-full rounded-card border bg-card shadow-card">
      <div className="grid min-w-[720px] grid-cols-[3rem_repeat(7,1fr)]">
        <div aria-hidden />
        {days.map((d) => (
          <Link
            key={d}
            href={dayHref(d)}
            className={cn(
              "border-b border-l px-2 py-1.5 text-xs hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              d === today && "bg-highlight-soft font-semibold",
            )}
          >
            {formatInZone(d, "date", timeZone)}
          </Link>
        ))}
        <div aria-hidden className="relative text-xs text-muted-foreground tabular" style={{ height }}>
          {hours.map((h) => (
            <span key={h} className="absolute right-1" style={{ top: (h * 60 - DAY_START) * PX_PER_MIN }}>
              {String(h).padStart(2, "0")}:00
            </span>
          ))}
        </div>
        {days.map((d) => (
          <ol key={d} aria-label={formatInZone(d, "dateLong", timeZone)} className="relative border-l" style={{ height }}>
            {(byDay.get(d) ?? []).map((item) => {
              const start = Math.max(minutesInZone(item.start, timeZone), DAY_START);
              const endDay = localDateInZone(item.end, timeZone);
              const end = endDay > d ? DAY_END : Math.min(minutesInZone(item.end, timeZone), DAY_END);
              return (
                <li
                  key={item.id}
                  className="absolute inset-x-0.5"
                  style={{ top: (start - DAY_START) * PX_PER_MIN, height: Math.max((end - start) * PX_PER_MIN, 22) }}
                >
                  <ItemChip item={item} timeZone={timeZone} />
                </li>
              );
            })}
          </ol>
        ))}
      </div>
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
  );
}

function AgendaView({ items, timeZone, today }: CalendarGridProps) {
  const byDay = groupByDay(items, timeZone);
  if (byDay.size === 0) return <p className="rounded-card border bg-card p-4 text-sm text-muted-foreground shadow-card">Nothing scheduled.</p>;
  return (
    <div className="flex flex-col gap-4">
      {[...byDay.entries()].map(([day, dayItems]) => (
        <section key={day} aria-labelledby={`agenda-${day}`}>
          <h3 id={`agenda-${day}`} className="mb-2 text-sm font-medium">
            {day === today ? "Today, " : today && day === addDays(today, 1) ? "Tomorrow, " : ""}
            {formatInZone(day, "dateLong", timeZone)}
          </h3>
          <ItemGroup className="gap-2">
            {dayItems.map((item) => {
              const style = calendarKindStyle[item.kind];
              return (
                <Item
                  key={item.id}
                  variant="outline"
                  size="sm"
                  className={cn(stripe, style.stripe, "rounded-card bg-card")}
                  render={<Link href={item.href} />}
                >
                  <ItemContent>
                    <ItemTitle>
                      <span className="sr-only">{style.label}: </span>
                      {item.title}
                    </ItemTitle>
                    <ItemDescription className="tabular">
                      {time(item.start, timeZone)} to {time(item.end, timeZone)}
                    </ItemDescription>
                  </ItemContent>
                </Item>
              );
            })}
          </ItemGroup>
        </section>
      ))}
    </div>
  );
}
