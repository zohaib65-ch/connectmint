// A bordered list of linked figures. Every stat goes somewhere: no decorative KPI tiles.

import Link from "next/link";
import { ChevronRightIcon } from "lucide-react";

export type Stat = {
  label: string;
  value: number | string;
  href: string;
  hint?: string;
};

export function StatGroup({ stats, label = "Summary" }: { stats: Stat[]; label?: string }) {
  return (
    <div className="@container">
      <ul aria-label={label} className="grid gap-px overflow-hidden rounded-card border bg-border @xs:grid-cols-2 @2xl:flex">
        {stats.map((stat) => (
          <li key={stat.label} className="min-w-0 flex-1 bg-card">
            <Link
              href={stat.href}
              className="group flex min-h-11 items-center gap-3 px-4 py-3 transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm text-muted-foreground">{stat.label}</span>
                <span className="block text-2xl font-semibold tabular">
                  {typeof stat.value === "number" ? stat.value.toLocaleString("en-GB") : stat.value}
                </span>
                {stat.hint ? <span className="block truncate text-xs text-muted-foreground">{stat.hint}</span> : null}
              </span>
              <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
