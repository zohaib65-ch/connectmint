import Link from "next/link";
import { cn } from "@/lib/utils";

export type DirectoryTab = "people" | "households" | "groups";

/** People, Households and Groups are sub-routes; the active tab follows the URL. */
export function DirectoryTabs({ base, active, showGroups }: { base: string; active: DirectoryTab; showGroups: boolean }) {
  const tabs: { id: DirectoryTab; label: string; href: string }[] = [
    { id: "people", label: "People", href: `${base}/directory` },
    { id: "households", label: "Households", href: `${base}/directory/households` },
    ...(showGroups ? [{ id: "groups" as const, label: "Groups", href: `${base}/directory/groups` }] : []),
  ];
  return (
    <nav aria-label="Directory" className="-mx-4 mb-4 overflow-x-auto px-4">
      <ul className="inline-flex min-w-max gap-1 rounded-control bg-muted p-1">
        {tabs.map((t) => (
          <li key={t.id}>
            <Link
              href={t.href}
              aria-current={t.id === active ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center rounded-control px-4 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                t.id === active && "bg-card text-foreground shadow-sm",
              )}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
