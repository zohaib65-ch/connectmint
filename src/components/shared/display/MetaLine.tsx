import { Children, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Meta details as separate items (no "·" separators, design-system § Never do). Falsy items are skipped. */
export function MetaLine({ children, className }: { children: ReactNode; className?: string }) {
  const items = Children.toArray(children).filter(Boolean);
  if (!items.length) return null;
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-x-3 gap-y-0.5", className)}>
      {items.map((item, i) => (
        <span key={i}>{item}</span>
      ))}
    </span>
  );
}
