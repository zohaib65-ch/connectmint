// URL model for CAL-01: ?view=month|week&date=YYYY-MM-DD&kinds=a,b&committeeId=&mine=1&item=
import { addDays, monthDays, weekDays, type CalendarItem, type CalendarItemKind } from "@/components/shared/data/calendar-utils";
import { calendarKinds, type CalendarFeedItem, type CalendarKind } from "@/lib/api/domains/calendar/types";
import { zonedToUtc } from "@/lib/format/date";

export type CalendarParams = {
  view: "month" | "week";
  date: string;
  kinds: CalendarKind[];
  committeeId?: string;
  mine: boolean;
  item?: string;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function parseCalendarParams(sp: Record<string, string | string[] | undefined>, today: string): CalendarParams {
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]) ?? "";
  const date = DATE.test(one("date")) && !Number.isNaN(Date.parse(one("date"))) ? one("date") : today;
  const kinds = one("kinds")
    .split(",")
    .filter((k): k is CalendarKind => (calendarKinds as readonly string[]).includes(k));
  return {
    view: one("view") === "week" ? "week" : "month",
    date,
    kinds,
    committeeId: one("committeeId") || undefined,
    mine: one("mine") === "1",
    item: one("item") || undefined,
  };
}

export function rangeFor(p: CalendarParams, weekStartsOn = 1): { from: string; to: string } {
  const days = p.view === "week" ? weekDays(p.date, weekStartsOn) : monthDays(p.date, weekStartsOn);
  return { from: days[0] ?? p.date, to: days.at(-1) ?? p.date };
}

export function shiftDate(p: CalendarParams, dir: -1 | 1): string {
  if (p.view === "week") return addDays(p.date, 7 * dir);
  const [y, m] = p.date.split("-").map(Number);
  const d = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1 + dir, 1));
  return d.toISOString().slice(0, 10);
}

export function hrefFor(p: CalendarParams, patch: Partial<CalendarParams>): string {
  const n = { ...p, ...patch };
  const q = new URLSearchParams({ view: n.view, date: n.date });
  if (n.kinds.length) q.set("kinds", n.kinds.join(","));
  if (n.committeeId) q.set("committeeId", n.committeeId);
  if (n.mine) q.set("mine", "1");
  if (n.item) q.set("item", n.item);
  return `?${q.toString()}`;
}

const gridKind: Record<CalendarKind, CalendarItemKind> = {
  event: "event",
  rsvp: "event",
  meeting: "meeting",
  school: "school",
  bus_shift: "bus",
  booking: "booking",
  household_task: "task",
};

export const kindLabels: Record<CalendarKind, string> = {
  event: "Events",
  rsvp: "My RSVPs",
  meeting: "Committee meetings",
  school: "School dates",
  bus_shift: "Bus shifts",
  booking: "Facility bookings",
  household_task: "Household tasks",
};

/** Feed items to grid items; each opens the item dialog through ?item= so the shared grid keeps plain links. */
export function toGridItems(items: CalendarFeedItem[], p: CalendarParams, timeZone: string): CalendarItem[] {
  return items.map((i) => ({
    id: i.id,
    title: i.allDay ? i.title : i.title,
    kind: i.kind === "school" && i.holiday ? "holiday" : gridKind[i.kind],
    start: i.startAt ?? zonedToUtc(i.date ?? p.date, "00:00", timeZone),
    end: i.endAt ?? zonedToUtc(i.endDate ?? i.date ?? p.date, "23:59", timeZone),
    href: hrefFor(p, { item: i.id }),
  }));
}
