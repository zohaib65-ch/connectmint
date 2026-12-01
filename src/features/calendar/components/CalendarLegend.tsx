import { calendarKindStyle, type CalendarItem } from "@/components/shared/data/CalendarGrid";
import { cn } from "@/lib/utils";

/** One entry per kind present: colour stripe plus text label. */
export function CalendarLegend({ items }: { items: CalendarItem[] }) {
  const kinds = [...new Set(items.map((i) => i.kind))];
  if (!kinds.length) return null;
  return (
    <ul aria-label="Legend" className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
      {kinds.map((k) => (
        <li
          key={k}
          className={cn(
            "relative pl-3 before:absolute before:inset-y-0.5 before:left-0 before:w-1 before:rounded",
            calendarKindStyle[k].stripe,
          )}
        >
          {calendarKindStyle[k].label}
        </li>
      ))}
    </ul>
  );
}
