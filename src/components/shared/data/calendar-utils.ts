// Zone-free calendar arithmetic on local "YYYY-MM-DD" dates (UTC noon avoids DST edges).

import { localDateInZone } from "@/lib/format/date";

export type CalendarItemKind = "event" | "meeting" | "school" | "holiday" | "bus" | "booking" | "task" | "work" | "leave" | "leave_pending" | "shopping";

export type CalendarItem = { id: string; title: string; start: string; end: string; kind: CalendarItemKind; href: string };

const toUtc = (d: string) => new Date(`${d}T12:00:00Z`);
const fromUtc = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(date: string, days: number): string {
  const d = toUtc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUtc(d);
}

export function weekStart(date: string, weekStartsOn: number): string {
  const offset = (toUtc(date).getUTCDay() - weekStartsOn + 7) % 7;
  return addDays(date, -offset);
}

export function weekDays(anchor: string, weekStartsOn: number): string[] {
  const start = weekStart(anchor, weekStartsOn);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** Whole weeks covering the anchor's month. */
export function monthDays(anchor: string, weekStartsOn: number): string[] {
  const first = `${anchor.slice(0, 7)}-01`;
  const start = weekStart(first, weekStartsOn);
  const month = anchor.slice(0, 7);
  const days: string[] = [];
  for (let d = start; days.length % 7 !== 0 || d.slice(0, 7) <= month; d = addDays(d, 1)) {
    if (days.length >= 42) break;
    days.push(d);
  }
  return days;
}

/** Items keyed by the local date they start on, sorted by start time. */
export function groupByDay(items: CalendarItem[], timeZone: string): Map<string, CalendarItem[]> {
  const map = new Map<string, CalendarItem[]>();
  for (const item of [...items].sort((a, b) => a.start.localeCompare(b.start))) {
    const day = localDateInZone(item.start, timeZone);
    map.set(day, [...(map.get(day) ?? []), item]);
  }
  return new Map([...map.entries()].sort(([a], [b]) => a.localeCompare(b)));
}
