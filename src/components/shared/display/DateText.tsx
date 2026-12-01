import { formatInZone, formatRelativeDay, type DateFormat } from "@/lib/format/date";
import { cn } from "@/lib/utils";

export type DateTextProps = {
  value: string;
  /** "relative" renders "Today 07:40" / "Tomorrow 07:40" / a full date. */
  format: DateFormat | "relative" | "timeRange";
  end?: string;
  timeZone: string;
  locale?: string;
  className?: string;
};

/** Always in the camp's time zone, wrapped in a semantic <time>. */
export function DateText({ value, format, end, timeZone, locale, className }: DateTextProps) {
  let text: string;
  if (format === "relative") text = formatRelativeDay(value, timeZone, undefined, locale);
  else if (format === "timeRange" && end)
    text = `${formatInZone(value, "time", timeZone, locale)} to ${formatInZone(end, "time", timeZone, locale)}`;
  else text = formatInZone(value, format === "timeRange" ? "time" : format, timeZone, locale);
  return (
    <time dateTime={value} className={cn("tabular", className)}>
      {text}
    </time>
  );
}
