"use client";

// Route tabs: a tab bar whose items change the URL (sections, filters, ranges). Same look as shadcn Tabs (the
// classes come from components/ui/tabs-styles), but rendered as links with aria-current, which is the correct
// pattern for navigation. For in-page panels use Tabs/TabsList/TabsTrigger/TabsContent.

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { tabsCountClassName, tabsListVariants, tabsTriggerClassName } from "@/components/ui/tabs-styles";
import { cn } from "@/lib/utils";

export type NavTab = { id: string; label: ReactNode; href: string; count?: number };

export type NavTabsProps = {
  label: string;
  tabs: NavTab[];
  active: string;
  /** Kept for call-site compatibility; every tab bar uses the brand underline. */
  variant?: "default" | "line";
  /** Keep the scroll position when switching (filters inside a page). */
  scroll?: boolean;
  className?: string;
};

export function NavTabs({ label, tabs, active, scroll, className }: NavTabsProps) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const el = list.current?.querySelector<HTMLElement>("[aria-current=page]");
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);
  return (
    <nav aria-label={label} className={cn("min-w-0", className)}>
      <div data-slot="tabs" data-orientation="horizontal" data-horizontal="" className="group/tabs flex w-full">
        <ul ref={list} data-slot="tabs-list" className={tabsListVariants()}>
          {tabs.map((t) => {
            const on = t.id === active;
            return (
              <li key={t.id} className="flex shrink-0">
                <Link
                  href={t.href}
                  scroll={scroll}
                  aria-current={on ? "page" : undefined}
                  data-active={on ? "" : undefined}
                  data-slot="tabs-trigger"
                  className={cn(...tabsTriggerClassName)}
                >
                  {t.label}
                  {t.count !== undefined ? <span className={tabsCountClassName}>{t.count}</span> : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
