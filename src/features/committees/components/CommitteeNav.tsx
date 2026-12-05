"use client";

import { usePathname } from "next/navigation";
import { NavTabs } from "@/components/shared/data/NavTabs";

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
  const active = visible.find((t) => activeOf(t.segment))?.segment ?? "";
  return (
    <NavTabs
      label="Committee workspace"
      variant="line"
      active={active}
      tabs={visible.map((t) => ({ id: t.segment, label: t.label, href: t.segment ? `${href}/${t.segment}` : href }))}
    />
  );
}
