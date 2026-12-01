// Dates in the camp's time zone with native Intl.DateTimeFormat (no time-zone package).
// API instants are ISO 8601 UTC; local calendar dates are "YYYY-MM-DD" and are never shifted.

export type DateFormat = "date" | "dateLong" | "time" | "datetime" | "weekday" | "dayMonth";

const patterns: Record<DateFormat, Intl.DateTimeFormatOptions> = {
  date: { weekday: "short", day: "numeric", month: "short" },
  dateLong: { weekday: "long", day: "numeric", month: "long", year: "numeric" },
  time: { hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  datetime: { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  weekday: { weekday: "long" },
  dayMonth: { day: "numeric", month: "short" },
};

const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

function toDate(value: string | Date): { date: Date; isLocalDate: boolean } {
  if (value instanceof Date) return { date: value, isLocalDate: false };
  if (LOCAL_DATE.test(value)) return { date: new Date(`${value}T12:00:00Z`), isLocalDate: true };
  return { date: new Date(value), isLocalDate: false };
}

export function formatInZone(value: string | Date, format: DateFormat, timeZone: string, locale = "en-GB"): string {
  const { date, isLocalDate } = toDate(value);
  return new Intl.DateTimeFormat(locale, { ...patterns[format], timeZone: isLocalDate ? "UTC" : timeZone }).format(date).replace(",", "");
}

/** The calendar date ("YYYY-MM-DD") of an instant in the camp's time zone. */
export function localDateInZone(value: string | Date, timeZone: string): string {
  const { date } = toDate(value);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Minutes since local midnight in the camp's time zone (used to place items on the Today strip). */
export function minutesInZone(value: string | Date, timeZone: string): number {
  const { date } = toDate(value);
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return hour * 60 + minute;
}

/** "Today 07:40", "Tomorrow 07:40", or "Tue 3 Mar 07:40" in the camp's zone. */
export function formatRelativeDay(value: string | Date, timeZone: string, now: Date = new Date(), locale = "en-GB"): string {
  const day = localDateInZone(value, timeZone);
  const today = localDateInZone(now, timeZone);
  const tomorrow = localDateInZone(new Date(now.getTime() + 86_400_000), timeZone);
  const time = formatInZone(value, "time", timeZone, locale);
  if (day === today) return `Today ${time}`;
  if (day === tomorrow) return `Tomorrow ${time}`;
  return formatInZone(value, "datetime", timeZone, locale);
}

/** "In 5 min", "5 min ago", "Just now" for live updates. */
export function formatFromNow(value: string | Date, now: Date = new Date()): string {
  const diffMin = Math.round((toDate(value).date.getTime() - now.getTime()) / 60_000);
  if (Math.abs(diffMin) < 1) return "Just now";
  const abs = Math.abs(diffMin);
  const amount = abs < 60 ? `${abs} min` : abs < 1440 ? `${Math.round(abs / 60)} h` : `${Math.round(abs / 1440)} d`;
  return diffMin > 0 ? `In ${amount}` : `${amount} ago`;
}

/** The zone label shown when the viewer's device zone differs from the camp's. */
export function zoneSuffix(timeZone: string, deviceZone?: string): string | null {
  const device = deviceZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (device === timeZone) return null;
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, timeZoneName: "short" }).formatToParts(new Date());
  return parts.find((p) => p.type === "timeZoneName")?.value ?? timeZone;
}

/** Offset in minutes of `timeZone` from UTC at the given instant (positive east of UTC). */
function zoneOffsetMinutes(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
  return Math.round((asUtc - instant) / 60_000);
}

/** Camp-local date ("YYYY-MM-DD") and time ("HH:mm") to an ISO UTC instant. */
export function zonedToUtc(localDate: string, time: string, timeZone: string): string {
  const [y, m, d] = localDate.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1, hh ?? 0, mm ?? 0);
  let instant = guess - zoneOffsetMinutes(guess, timeZone) * 60_000;
  instant = guess - zoneOffsetMinutes(instant, timeZone) * 60_000;
  return new Date(instant).toISOString();
}

/** Add whole days to a local "YYYY-MM-DD" date. */
export function addDaysToLocalDate(localDate: string, days: number): string {
  const [y, m, d] = localDate.split("-").map(Number);
  const date = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days));
  return date.toISOString().slice(0, 10);
}
