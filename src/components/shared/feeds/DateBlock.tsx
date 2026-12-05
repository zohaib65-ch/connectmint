import { cn } from "@/lib/utils";

function datePart(value: string, timeZone: string, part: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-GB", { ...part, timeZone }).format(new Date(value));
}

export type DateBlockProps = {
  value: string;
  timeZone: string;
  /** Today or a highlighted item: gold tint instead of lavender (dark ink text on it, 14:1). */
  highlight?: boolean;
  size?: "md" | "lg";
  className?: string;
};

/** Prominent date tile (client design): big day number with the month below, on a lavender tile. */
export function DateBlock({ value, timeZone, highlight, size = "md", className }: DateBlockProps) {
  return (
    <time
      dateTime={value}
      className={cn(
        "flex shrink-0 flex-col items-center justify-center rounded-tile",
        size === "lg" ? "size-16" : "size-14",
        highlight ? "bg-highlight-soft text-foreground" : "bg-secondary text-primary",
        className,
      )}
    >
      <span className={cn("tabular font-heading leading-none font-bold", size === "lg" ? "text-2xl" : "text-xl")}>
        {datePart(value, timeZone, { day: "numeric" })}
      </span>
      <span className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide">{datePart(value, timeZone, { month: "short" })}</span>
    </time>
  );
}
