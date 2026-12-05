import { NavTabs } from "@/components/shared/data/NavTabs";

export type DirectoryTab = "people" | "households" | "groups";

/** People, Households and Groups are sub-routes; the active tab follows the URL. */
export function DirectoryTabs({ base, active, showGroups }: { base: string; active: DirectoryTab; showGroups: boolean }) {
  const tabs: { id: DirectoryTab; label: string; href: string }[] = [
    { id: "people", label: "People", href: `${base}/directory` },
    { id: "households", label: "Households", href: `${base}/directory/households` },
    ...(showGroups ? [{ id: "groups" as const, label: "Groups", href: `${base}/directory/groups` }] : []),
  ];
  return <NavTabs label="Directory" tabs={tabs} active={active} className="mb-4" />;
}
