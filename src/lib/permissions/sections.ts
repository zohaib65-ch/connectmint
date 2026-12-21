// Every navigable section: one real route under /c/[camp]/(shell)/<segment>, who may open it and which plan feature
// unlocks it. The nav model, the route guards and the pending-screen pages all read from this table.

import type { NavIconName, NavItem, NavModel } from "@/components/layout/nav";
import type { FeatureKey } from "@/lib/entitlements/plans";
import type { Access } from "./access";

export type SectionId =
  | "home"
  | "explore"
  | "calendar"
  | "messages"
  | "account"
  | "notifications"
  | "guide"
  | "map"
  | "directory"
  | "wall"
  | "groups"
  | "committees"
  | "events"
  | "facilities"
  | "school"
  | "documents"
  | "rewards"
  | "marketplace"
  | "feedback"
  | "maintenance"
  | "bus"
  | "home-connect"
  | "finance"
  | "coordinator"
  | "admin"
  | "staff"
  | "crew"
  | "assistant";

export type Section = {
  id: SectionId;
  label: string;
  /** Page title and the one-line description under it. */
  title: string;
  description: string;
  icon: NavIconName;
  group: "primary" | "community" | "household" | "finance" | "coordinator" | "admin" | "staff" | "crew" | "hidden";
  feature?: FeatureKey;
  /** Who may open the route. Hidden from navigation when false. */
  allowed: (access: Access) => boolean;
  /** Denial copy when `allowed` is false (defaults to the generic role message). */
  deniedReason?: string;
  /** Screen IDs in docs/screens.md this route hosts. */
  screens: string[];
};

const hasKey = (a: Access, ...keys: string[]) => a.permissions.some((p) => keys.includes(p.key));
const isRole = (a: Access, ...roles: string[]) => a.roles.some((r) => roles.includes(r.role));
const resident = (a: Access) => isRole(a, "resident");
const anyone = () => true;

export const sections: Section[] = [
  {
    id: "home",
    label: "Home",
    title: "Home",
    description: "Your day, notices and what's coming up in camp.",
    icon: "home",
    group: "primary",
    allowed: anyone,
    screens: ["HOME-01"],
  },
  {
    id: "explore",
    label: "Explore",
    title: "Explore",
    description: "Every tool you can use in this community.",
    icon: "explore",
    group: "primary",
    allowed: anyone,
    screens: ["EXP-01"],
  },
  {
    id: "calendar",
    label: "Calendar",
    title: "Calendar",
    description: "Events, meetings, school days, bus shifts, bookings and household tasks in one place.",
    icon: "calendar",
    group: "primary",
    allowed: anyone,
    screens: ["CAL-01"],
  },
  {
    id: "messages",
    label: "Messages",
    title: "Messages",
    description: "Direct messages, groups and camp channels.",
    icon: "messages",
    group: "primary",
    allowed: anyone,
    feature: "messaging",
    screens: ["MSG-01", "MSG-02", "MSG-03", "MSG-04"],
  },
  {
    id: "account",
    label: "My Account",
    title: "My account",
    description: "Your profile, privacy, household, notifications and security.",
    icon: "account",
    group: "primary",
    allowed: anyone,
    screens: ["ACC-01", "ACC-02", "ACC-03", "ACC-04", "ACC-05", "ACC-06", "ACC-07"],
  },
  {
    id: "notifications",
    label: "Notifications",
    title: "Notifications",
    description: "Updates from your camp, newest first.",
    icon: "notifications",
    group: "hidden",
    allowed: anyone,
    screens: ["NTF-01"],
  },

  {
    id: "guide",
    label: "Camp Guide",
    title: "Camp Guide",
    description: "About the camp, policies, contacts, FAQs and local resources.",
    icon: "guide",
    group: "community",
    feature: "guide",
    allowed: anyone,
    screens: ["GDE-01", "GDE-02"],
  },
  {
    id: "map",
    label: "Camp map",
    title: "Camp map",
    description: "The current camp map. Zoom, pan and open it full screen.",
    icon: "map",
    group: "community",
    feature: "map",
    allowed: anyone,
    screens: ["MAP-01"],
  },
  {
    id: "directory",
    label: "Directory",
    title: "Directory",
    description: "Neighbours, households and groups who chose to be listed.",
    icon: "directory",
    group: "community",
    feature: "directory",
    allowed: (a) => resident(a) || isRole(a, "camp_admin", "coordinator"),
    screens: ["DIR-01", "DIR-02", "DIR-03", "DIR-04", "DIR-05"],
  },
  {
    id: "wall",
    label: "Social wall",
    title: "Social wall",
    description: "Posts, questions and polls from your neighbours.",
    icon: "wall",
    group: "community",
    feature: "wall",
    allowed: (a) => resident(a) || isRole(a, "camp_admin", "coordinator"),
    screens: ["WAL-01", "WAL-02"],
  },
  {
    id: "groups",
    label: "Groups",
    title: "Groups",
    description: "Resident groups for shared interests, parents and neighbours.",
    icon: "groups",
    group: "community",
    feature: "messaging",
    allowed: resident,
    screens: ["GRP-01", "GRP-02", "GRP-03", "GRP-04", "GRP-05", "GRP-06", "GRP-07"],
  },
  {
    id: "committees",
    label: "Committees",
    title: "Committees",
    description: "Camp committees, their members, meetings and projects.",
    icon: "committees",
    group: "community",
    feature: "committees.basic",
    allowed: resident,
    screens: ["COM-01", "COM-02", "COM-03", "COM-04", "COM-05", "COM-06", "COM-07", "COM-08", "COM-09", "COM-10", "COM-11", "COM-12"],
  },
  {
    id: "events",
    label: "Events",
    title: "Events",
    description: "What's on in camp, and the events you're helping to run.",
    icon: "calendar",
    group: "community",
    feature: "events",
    allowed: anyone,
    screens: ["EVT-01", "EVT-02", "EVT-03", "EVT-04", "EVT-05", "EVT-06", "EVT-07", "EVT-08"],
  },
  {
    id: "facilities",
    label: "Facilities",
    title: "Facilities",
    description: "Book the hall, courts, pool and other shared spaces.",
    icon: "facilities",
    group: "community",
    feature: "facilities",
    allowed: (a) => resident(a) || hasKey(a, "facility.manage"),
    deniedReason: "Facilities are for residents and camp managers. Ask your camp admin if you need access.",
    screens: ["FAC-01", "FAC-02", "FAC-03", "FAC-04"],
  },
  {
    id: "school",
    label: "School",
    title: "School hub",
    description: "School calendar, notices, activities and documents.",
    icon: "school",
    group: "community",
    feature: "school",
    allowed: (a) => resident(a) || isRole(a, "camp_admin", "coordinator"),
    deniedReason: "The School hub is for camp residents. Ask your camp admin if you need access.",
    screens: ["SCH-01", "SCH-02"],
  },
  {
    id: "documents",
    label: "Documents",
    title: "Documents",
    description: "Shared folders and files you have access to.",
    icon: "documents",
    group: "community",
    feature: "documents",
    allowed: anyone,
    screens: ["DOC-01", "DOC-02", "DOC-03"],
  },
  {
    id: "rewards",
    label: "Rewards",
    title: "Rewards",
    description: "Your points, achievements and redemptions.",
    icon: "duty",
    group: "community",
    feature: "rewards",
    allowed: (a) => resident(a) || hasKey(a, "rewards.manage"),
    deniedReason: "Rewards are for residents.",
    screens: ["RWD-01"],
  },
  {
    id: "marketplace",
    label: "Marketplace",
    title: "Marketplace",
    description: "The Connect Marketplace: approved businesses, verified household staff and the staff directory.",
    icon: "committees",
    group: "community",
    feature: "marketplace",
    allowed: (a) => resident(a) || isRole(a, "camp_admin"),
    deniedReason: "The staff marketplace is for resident households.",
    screens: ["MKT-01", "MKT-02", "MKT-03"],
  },
  {
    id: "feedback",
    label: "Feedback",
    title: "Feedback",
    description: "Ideas, polls and surveys for improving camp life.",
    icon: "notices",
    group: "community",
    feature: "feedback",
    allowed: resident,
    deniedReason: "Feedback is for residents.",
    screens: ["FBK-01", "FBK-02", "FBK-03"],
  },
  {
    id: "maintenance",
    label: "Maintenance",
    title: "Maintenance",
    description: "Report a problem and follow your household's requests.",
    icon: "maintenance",
    group: "community",
    feature: "maintenance",
    allowed: (a) => resident(a) || hasKey(a, "maintenance.manage"),
    screens: ["MNT-01", "MNT-02", "MNT-03", "MNT-04", "MNT-06", "MNT-07"],
  },

  {
    id: "bus",
    label: "Bus duty",
    title: "Bus duty",
    description: "Rides, live status, duty shifts and the bus channel.",
    icon: "bus",
    group: "household",
    feature: "bus",
    allowed: (a) => hasKey(a, "bus.participate", "bus.enroll", "bus.shift.claim", "bus.coordinate", "bus.operate", "admin.access"),
    deniedReason: "Bus duty isn't part of your household's plan this term.",
    screens: [
      "BUS-01",
      "BUS-02",
      "BUS-03",
      "BUS-04",
      "BUS-05",
      "BUS-06",
      "BUS-07",
      "BUS-08",
      "BUS-09",
      "BUS-10",
      "BUS-11",
      "BUS-12",
      "BUS-13",
      "BUS-14",
      "BUS-15",
      "BUS-16",
    ],
  },
  {
    id: "home-connect",
    label: "My household",
    title: "My household",
    description: "Household staff, tasks, checklists, groceries and meal plans. Private to your household.",
    icon: "household",
    group: "household",
    feature: "home_connect",
    allowed: (a) => hasKey(a, "household.manage"),
    screens: ["HCL-01", "HCL-02", "HCL-03", "HCL-04", "HCL-05", "HCL-06", "HCL-07", "HCL-08", "HCL-09", "HCL-10"],
  },

  {
    id: "finance",
    label: "Finance",
    title: "Finance",
    description: "Budgets, requests, approvals, receipts and audit history.",
    icon: "finance",
    group: "finance",
    feature: "finance",
    allowed: (a) => hasKey(a, "finance.view", "finance.request"),
    screens: ["FIN-01", "FIN-02", "FIN-03", "FIN-04", "FIN-05", "FIN-06", "FIN-07", "FIN-08", "FIN-09", "FIN-10", "FIN-11", "FIN-12"],
  },
  {
    id: "coordinator",
    label: "Coordinator dashboard",
    title: "Coordinator dashboard",
    description: "The areas delegated to you and what needs your attention.",
    icon: "duty",
    group: "coordinator",
    allowed: (a) => hasKey(a, "coordinator.access"),
    screens: ["COO-01", "COO-02"],
  },
  {
    id: "admin",
    label: "Camp admin",
    title: "Camp admin",
    description: "Residents, roles, branding, content, delegations and billing.",
    icon: "admin",
    group: "admin",
    allowed: (a) => hasKey(a, "admin.access"),
    screens: [
      "ADM-01",
      "ADM-02",
      "ADM-03",
      "ADM-04",
      "ADM-05",
      "ADM-06",
      "ADM-07",
      "ADM-08",
      "ADM-09",
      "ADM-10",
      "ADM-11",
      "ADM-12",
      "ADM-13",
      "ADM-14",
      "ADM-15",
      "ADM-16",
      "ADM-17",
      "ADM-18",
      "ADM-19",
      "ADM-20",
      "ADM-21",
      "BIL-01",
      "BIL-02",
      "BIL-03",
    ],
  },
  {
    id: "staff",
    label: "My work",
    title: "My work",
    description: "Your checklist, tasks, work calendar, groceries and leave.",
    icon: "duty",
    group: "staff",
    feature: "home_connect",
    allowed: (a) => hasKey(a, "staff.workspace"),
    screens: ["STF-01", "STF-02", "STF-03", "STF-04", "STF-05", "STF-06"],
  },
  {
    id: "crew",
    label: "My jobs",
    title: "My jobs",
    description: "Maintenance requests assigned to you.",
    icon: "maintenance",
    group: "crew",
    feature: "maintenance",
    allowed: (a) => hasKey(a, "crew.workspace"),
    screens: ["MNT-05"],
  },
  {
    id: "assistant",
    label: "Assistant",
    title: "Connect AI",
    description: "Ask about camp policies, plan events and draft messages.",
    icon: "assistant",
    group: "community",
    feature: "ai",
    allowed: anyone,
    screens: ["AI-01", "AI-02"],
  },
];

export const sectionById = (id: SectionId): Section => {
  const s = sections.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown section ${id}`);
  return s;
};

const groupLabels: Record<Section["group"], string> = {
  primary: "",
  community: "Community",
  household: "Household",
  finance: "Finance",
  coordinator: "Coordinator",
  admin: "Camp admin",
  staff: "Household staff",
  crew: "Maintenance crew",
  hidden: "",
};

/** Camp admins get their own sidebar: only admin tools, no resident sections. */
const adminNav: { group: string; items: { label: string; path: string; icon: NavItem["icon"]; feature?: string }[] }[] = [
  {
    group: "People",
    items: [
      { label: "Residents", path: "/admin/residents", icon: "household" },
      { label: "Users and roles", path: "/admin/users", icon: "users" },
      { label: "Invitations", path: "/admin/invitations", icon: "invitations" },
      { label: "Committees", path: "/admin/committees", icon: "committees" },
      { label: "Delegations", path: "/admin/delegations", icon: "delegations" },
      { label: "Permissions", path: "/admin/permissions", icon: "permissions" },
    ],
  },
  {
    group: "Content",
    items: [
      { label: "Branding", path: "/admin/branding", icon: "branding" },
      { label: "Guide and School", path: "/admin/content", icon: "guide" },
      { label: "Policies", path: "/admin/policies", icon: "documents" },
      { label: "Camp map", path: "/admin/map", icon: "map" },
      { label: "Moderation", path: "/admin/moderation", icon: "moderation" },
      { label: "Maintenance routing", path: "/admin/maintenance-routing", icon: "maintenance" },
    ],
  },
  {
    group: "Camp",
    items: [
      { label: "Settings", path: "/admin/settings", icon: "settings" },
      { label: "Billing", path: "/admin/billing", icon: "billing" },
      { label: "Data exports", path: "/admin/exports", icon: "exports" },
      { label: "Security", path: "/admin/security", icon: "security" },
    ],
  },
];

export const isCampAdmin = (access: Access) => isRole(access, "camp_admin");

/** Builds the navigation for one camp from access and plan. Sections a role can never open are not rendered. */
export function buildNav(base: string, access: Access, features: readonly string[], unreadMessages = 0): NavModel {
  if (isCampAdmin(access))
    return {
      primary: [{ label: "Overview", href: `${base}/admin`, icon: "overview" }],
      tools: adminNav.map((g) => ({
        group: g.group,
        items: g.items.filter((i) => !i.feature || features.includes(i.feature)).map((i) => ({ label: i.label, href: `${base}${i.path}`, icon: i.icon })),
      })),
    };
  const item = (s: Section): NavItem => ({
    label: s.label,
    href: `${base}/${s.id}`,
    icon: s.icon,
    badge: s.id === "messages" && unreadMessages ? unreadMessages : undefined,
  });
  const visible = sections.filter((s) => s.allowed(access) && (!s.feature || features.includes(s.feature)));
  const primary = visible.filter((s) => s.group === "primary").map(item);
  const order: Section["group"][] = ["household", "community", "finance", "coordinator", "staff", "crew", "admin"];
  const tools = order
    .map((g) => ({ group: groupLabels[g], items: visible.filter((s) => s.group === g).map(item) }))
    .filter((g) => g.items.length > 0);
  return { primary, tools };
}
