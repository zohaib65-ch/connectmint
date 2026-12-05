"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRightIcon } from "lucide-react";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { cn } from "@/lib/utils";
import type { AccountNavItem } from "./nav-items";

const isActive = (pathname: string, item: AccountNavItem) =>
  item.key === "profile" ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);

/** Desktop: vertical nav of the account pages (lavender pill for the active page, like the sidebar), of the account pages, active state from the URL. */
export function AccountNav({ items }: { items: AccountNavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Account" className="sticky top-20">
      <ul className="flex flex-col gap-1">
        {items.map((item) => {
          const active = isActive(pathname, item);
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center rounded-full px-4 text-sm text-muted-foreground transition-colors hover:bg-card hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                  active && "bg-secondary font-semibold text-primary hover:bg-secondary",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Mobile ACC-01: the account pages as a list of rows. */
export function AccountHub({ items, extra }: { items: AccountNavItem[]; extra?: React.ReactNode }) {
  return (
    <nav aria-label="Account pages">
      <ul className="divide-y overflow-hidden rounded-card border bg-card shadow-card">
        {items
          .filter((i) => i.key !== "profile")
          .map((item) => (
            <li key={item.key}>
              <Item render={<Link href={item.href} />} className="min-h-14 rounded-none">
                <ItemContent>
                  <ItemTitle>{item.label}</ItemTitle>
                  <ItemDescription>{item.description}</ItemDescription>
                </ItemContent>
                <ItemActions>
                  <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
                </ItemActions>
              </Item>
            </li>
          ))}
        {extra}
      </ul>
    </nav>
  );
}
