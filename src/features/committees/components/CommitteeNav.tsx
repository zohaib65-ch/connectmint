"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

const tabs = [
  { segment: "", label: "Dashboard" },
  { segment: "members", label: "Members" },
  { segment: "projects", label: "Projects" },
  { segment: "meetings", label: "Meetings" },
  { segment: "volunteers", label: "Volunteers" },
  { segment: "reports", label: "Reports", needsReports: true },
  { segment: "documents", label: "Documents" },
] as const;

/** Workspace tabs as links (each tab is its own route). Shows only the tabs the viewer can open. */
export function CommitteeNav({ href, canViewReports }: { href: string; canViewReports: boolean }) {
  const pathname = usePathname();
  const visible = tabs.filter((t) => !("needsReports" in t) || canViewReports);
  const activeOf = (segment: string) => {
    if (!segment) return pathname === href || pathname === `${href}/edit`;
    return pathname === `${href}/${segment}` || pathname.startsWith(`${href}/${segment}/`);
  };
  return (
    <nav aria-label="Committee workspace">
      <ScrollArea className="w-full">
        <ul className="flex w-max gap-1 border-b">
          {visible.map((t) => {
            const active = activeOf(t.segment);
            return (
              <li key={t.label}>
                <Link
                  href={t.segment ? `${href}/${t.segment}` : href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "-mb-px inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-medium transition-colors",
                    active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </nav>
  );
}
