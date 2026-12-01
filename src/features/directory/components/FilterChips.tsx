import Link from "next/link";
import { XIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export type Chip = { key: string; label: string; href: string };

/** Active filters as removable chips, beside a "Clear filters" link. */
export function FilterChips({ chips, clearHref }: { chips: Chip[]; clearHref: string }) {
  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((c) => (
        <Badge key={c.key} variant="secondary" className="h-8 gap-1 rounded-control pr-0 pl-2.5 text-[13px]">
          {c.label}
          <Link
            href={c.href}
            aria-label={`Remove filter ${c.label}`}
            className="inline-flex size-8 items-center justify-center rounded-control hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <XIcon aria-hidden className="size-3.5" />
          </Link>
        </Badge>
      ))}
      <Link href={clearHref} className="inline-flex min-h-11 items-center px-2 text-sm font-medium underline-offset-4 hover:underline">
        Clear filters
      </Link>
    </div>
  );
}

/** href for `path` with the given params minus `drop` (and the page reset). */
export function hrefWithout(
  path: string,
  params: Record<string, string | undefined>,
  drop: string[],
  replace: Record<string, string> = {},
) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...params, ...replace })) if (v && !drop.includes(k) && k !== "page") sp.set(k, v);
  const s = sp.toString();
  return s ? `${path}?${s}` : path;
}
