import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type MetaItem = { label: string; value: ReactNode };

/** Labelled facts in place of "A · B · C" strings. */
export function MetaList({ items, className }: { items: MetaItem[]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm", className)}>
      {items.map((item) => (
        <div key={item.label} className="contents">
          <dt className="text-muted-foreground">{item.label}</dt>
          <dd className="min-w-0">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
