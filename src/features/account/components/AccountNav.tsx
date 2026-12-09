"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BellIcon,
  ChevronRightIcon,
  HeartIcon,
  HomeIcon,
  LockKeyholeIcon,
  ShieldIcon,
  UserIcon,
  UsersRoundIcon,
  type LucideIcon,
} from "lucide-react";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { cn } from "@/lib/utils";
import type { AccountNavItem, AccountNavKey } from "./nav-items";

const icons: Record<AccountNavKey, LucideIcon> = {
  profile: UserIcon,
  privacy: ShieldIcon,
  interests: HeartIcon,
  notifications: BellIcon,
  household: HomeIcon,
  security: LockKeyholeIcon,
  communities: UsersRoundIcon,
};
function NavIcon({ k, className }: { k: AccountNavKey; className?: string }) {
  const Icon = icons[k];
  return <Icon aria-hidden className={className} />;
}

const isActive = (pathname: string, item: AccountNavItem) =>
  item.key === "profile" ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);

/** Desktop: vertical nav of the account pages (lavender pill for the active page, like the sidebar), of the account pages, active state from the URL. */
export function AccountNav({ items }: { items: AccountNavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Account" className="sticky top-20 rounded-card border bg-card p-2 shadow-card">
      <ul className="flex flex-col gap-1">
        {items.map((item) => {
          const active = isActive(pathname, item);
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-full px-4 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                  active && "bg-secondary font-semibold text-primary hover:bg-secondary",
                )}
              >
                <NavIcon k={item.key} className="size-4 shrink-0" />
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
                <ItemMedia>
                  <span className="flex size-10 items-center justify-center rounded-full bg-accent text-primary">
                    <NavIcon k={item.key} className="size-5" />
                  </span>
                </ItemMedia>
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
