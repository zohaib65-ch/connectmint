// Recurrence value and its plain-English summary.

import { formatInZone } from "@/lib/format/date";

export type RecurrenceFreq = "once" | "daily" | "weekly" | "weekdays" | "biweekly" | "monthly" | "custom";

export type Recurrence = { freq: RecurrenceFreq; interval?: number; byWeekday?: number[]; until?: string; count?: number };

export const freqOptions: { value: RecurrenceFreq; label: string }[] = [
  { value: "once", label: "One time" },
  { value: "daily", label: "Every day" },
  { value: "weekly", label: "Every week" },
  { value: "weekdays", label: "On selected weekdays" },
  { value: "biweekly", label: "Every 2 weeks" },
  { value: "monthly", label: "Every month" },
  { value: "custom", label: "Every few days" },
];

/** 0 is Sunday, matching Date.getDay(). Listed Monday first. */
export const weekdayOptions = [1, 2, 3, 4, 5, 6, 0].map((d) => ({
  value: String(d),
  short: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d] as string,
  long: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d] as string,
}));

const joinAnd = (parts: string[]) => (parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`);

export function recurrenceSummary(r: Recurrence): string {
  let base: string;
  switch (r.freq) {
    case "once":
      return "Happens once";
    case "daily":
      base = "Every day";
      break;
    case "weekly":
      base = "Every week";
      break;
    case "biweekly":
      base = "Every 2 weeks";
      break;
    case "monthly":
      base = "Every month";
      break;
    case "custom": {
      const n = r.interval ?? 1;
      base = n === 1 ? "Every day" : `Every ${n} days`;
      break;
    }
    case "weekdays": {
      const days = weekdayOptions.filter((d) => r.byWeekday?.includes(Number(d.value))).map((d) => d.long);
      base = days.length ? `Every ${joinAnd(days)}` : "Choose at least one day";
      break;
    }
  }
  if (r.until) return `${base} until ${formatInZone(r.until, "dayMonth", "UTC")}`;
  if (r.count) return `${base}, ${r.count} ${r.count === 1 ? "time" : "times"}`;
  return base;
}
