"use client";

import { usePathname } from "next/navigation";
import { NavTabs, type NavTab } from "@/components/shared/data/NavTabs";

export type FinanceNavItem = { id: string; label: string; path: string };

/** Finance section tabs. Items are filtered by role on the server; each page still enforces its own access. */
export function FinanceNav({ base, items }: { base: string; items: FinanceNavItem[] }) {
  const pathname = usePathname();
  const tabs: NavTab[] = items.map((i) => ({ id: i.id, label: i.label, href: `${base}/finance${i.path}` }));
  // Longest matching path wins, so /finance/requests/… lights up Reimbursements and /finance only matches itself.
  const active =
    [...items]
      .filter((i) => (i.path === "" ? pathname === `${base}/finance` : pathname.startsWith(`${base}/finance${i.path}`)))
      .sort((a, b) => b.path.length - a.path.length)[0]?.id ??
    (pathname.startsWith(`${base}/finance/requests`) ? (items.some((i) => i.id === "approvals") ? "approvals" : "reimbursements") : "");
  if (items.length < 2) return null;
  return <NavTabs label="Finance sections" tabs={tabs} active={active} className="mb-6" />;
}
