"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { activeHref, navIcons, type NavItem } from "./nav";

/** Mobile primary navigation: exactly five items, labels always visible, 44px+ targets. Active item: lavender pill, purple icon and label. */
export function BottomNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const active = activeHref(items, pathname);
  return (
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="grid grid-cols-5">
        {items.map((item) => {
          const Icon = navIcons[item.icon];
          const isActive = item.href === active;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "relative flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors duration-[var(--motion-fast)]",
                  isActive ? "text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span className={cn("relative flex h-8 w-14 items-center justify-center rounded-full", isActive && "bg-secondary")}>
                  <Icon aria-hidden className="size-5" />
                  {item.badge ? (
                    <span className="absolute right-1.5 top-0.5 size-2 rounded-full bg-destructive">
                      <span className="sr-only">, {item.badge} unread</span>
                    </span>
                  ) : null}
                </span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
