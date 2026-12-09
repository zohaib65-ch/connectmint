// Platform console seed (PLT-01…06): synthetic tenants besides the five demo camps, support tickets and
// platform audit entries. Day offsets are relative to store build. Awaiting client confirmation of scope.

import type { PlanKey } from "@/lib/entitlements/plans";

export type SeedTenant = {
  id: string;
  name: string;
  slug: string;
  plan: PlanKey;
  status: "trialing" | "active" | "past_due" | "grace" | "suspended" | "cancelled";
  interval: "monthly" | "annual";
  residents: number;
  country: string;
  createdDay: number;
  ownerName: string;
};

const names = [
  ["Acacia Point", "AE"], ["Banyan Fields", "AE"], ["Cypress Gate", "SA"], ["Date Palm Court", "QA"], ["Eucalyptus Row", "OM"],
  ["Fig Tree Commons", "AE"], ["Ghaf Meadows", "AE"], ["Hawthorn Rise", "SA"], ["Iris Gardens", "BH"], ["Juniper Hills", "KW"],
  ["Kapok Lane", "AE"], ["Linden Park", "QA"], ["Magnolia Bay", "SA"], ["Neem Terrace", "OM"], ["Olive Grove", "AE"],
  ["Pine Crest", "KW"], ["Quince Village", "AE"], ["Rowan Heights", "SA"], ["Sidr Oasis", "AE"],
] as const;
const plans: PlanKey[] = ["starter", "plus", "plus", "premium", "starter", "enterprise", "plus", "premium", "starter", "plus", "plus", "starter", "premium", "plus", "starter", "plus", "enterprise", "starter", "plus"];
const statuses: SeedTenant["status"][] = ["active", "active", "trialing", "active", "past_due", "active", "active", "suspended", "active", "trialing", "active", "cancelled", "active", "grace", "active", "active", "active", "trialing", "active"];
const owners = ["Laila Aziz", "Rahul Menon", "Sophie Laurent", "Omar Haddad", "Ines Duarte", "Kenji Sato", "Maryam Qureshi", "Felix Braun", "Aisha Bello", "Tariq Nasser", "Clara Jensen", "Yousef Karam", "Nina Petrova", "Diego Ramos", "Hessa Al Marri", "Victor Lin", "Rana Saeed", "Adam Novak", "Zainab Idris"];

export const syntheticTenants: SeedTenant[] = names.map(([name, country], i) => ({
  id: `tnt_${name.toLowerCase().replace(/[^a-z]+/g, "_")}`,
  name,
  slug: name.toLowerCase().replace(/[^a-z]+/g, "-"),
  plan: plans[i]!,
  status: statuses[i]!,
  interval: i % 3 === 0 ? "annual" : "monthly",
  residents: 40 + ((i * 47) % 600),
  country,
  createdDay: -30 - i * 23,
  ownerName: owners[i]!,
}));

export type SeedTicket = {
  id: string;
  tenantId: string;
  subject: string;
  category: "billing" | "access" | "bug" | "data" | "other";
  priority: "low" | "normal" | "high" | "urgent";
  status: "open" | "pending" | "resolved";
  openedHoursAgo: number;
  requester: string;
  assignee?: string;
  messages: { by: string; hoursAgo: number; body: string; internal?: boolean }[];
};

export const supportTickets: SeedTicket[] = [
  { id: "tkt_101", tenantId: "camp_birch", subject: "Card declined but the bank says it's fine", category: "billing", priority: "high", status: "open", openedHoursAgo: 5, requester: "Eleanor Whitfield", messages: [{ by: "Eleanor Whitfield", hoursAgo: 5, body: "Our renewal failed twice. The bank says there's no block. Can you check?" }] },
  { id: "tkt_102", tenantId: "camp_alder", subject: "Import stuck on validating", category: "data", priority: "normal", status: "pending", openedHoursAgo: 30, requester: "Aiko Tanaka", assignee: "Morgan Ellis", messages: [{ by: "Aiko Tanaka", hoursAgo: 30, body: "My CSV import has said validating for a while." }, { by: "Morgan Ellis", hoursAgo: 28, body: "Could you send the file name and the time you started it?" }] },
  { id: "tkt_103", tenantId: "tnt_cypress_gate", subject: "How do we add a second admin during the trial?", category: "access", priority: "low", status: "open", openedHoursAgo: 52, requester: "Sophie Laurent", messages: [{ by: "Sophie Laurent", hoursAgo: 52, body: "We want our deputy manager to help set things up." }] },
  { id: "tkt_104", tenantId: "tnt_hawthorn_rise", subject: "Account suspended — need our data", category: "data", priority: "urgent", status: "open", openedHoursAgo: 2, requester: "Felix Braun", messages: [{ by: "Felix Braun", hoursAgo: 2, body: "We're moving providers and need a full export." }] },
  { id: "tkt_105", tenantId: "camp_elm", subject: "Downgrade questions", category: "billing", priority: "normal", status: "resolved", openedHoursAgo: 200, requester: "Chidi Okafor", assignee: "Morgan Ellis", messages: [{ by: "Chidi Okafor", hoursAgo: 200, body: "What happens to Connect AI history when we move to Plus?" }, { by: "Morgan Ellis", hoursAgo: 190, body: "It's kept for 90 days and you can export it." }] },
  { id: "tkt_106", tenantId: "tnt_eucalyptus_row", subject: "Invoice shows wrong company name", category: "billing", priority: "low", status: "open", openedHoursAgo: 75, requester: "Ines Duarte", messages: [{ by: "Ines Duarte", hoursAgo: 75, body: "Please change the billed name to Eucalyptus Row Owners Association." }] },
  { id: "tkt_107", tenantId: "tnt_neem_terrace", subject: "Residents can't see the bus page", category: "bug", priority: "high", status: "open", openedHoursAgo: 9, requester: "Diego Ramos", messages: [{ by: "Diego Ramos", hoursAgo: 9, body: "Since yesterday nobody sees Bus in the menu." }, { by: "Morgan Ellis", hoursAgo: 8, body: "Tenant is in grace; bus remains on. Checking entitlements.", internal: true }] },
];

export const platformAuditSeed: { minutesAgo: number; actor: string; action: string; tenantId?: string; reason?: string }[] = [
  { minutesAgo: 60 * 3, actor: "Morgan Ellis", action: "Extended grace period by 7 days", tenantId: "tnt_neem_terrace", reason: "Bank transfer in progress." },
  { minutesAgo: 60 * 26, actor: "Morgan Ellis", action: "Added entitlement override: Integrations", tenantId: "camp_elm", reason: "Pilot of the calendar sync integration." },
  { minutesAgo: 60 * 24 * 4, actor: "System", action: "Suspended after grace period", tenantId: "tnt_hawthorn_rise" },
  { minutesAgo: 60 * 24 * 9, actor: "Morgan Ellis", action: "Changed plan price: Premium annual", reason: "2027 price list." },
];
