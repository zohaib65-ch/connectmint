// M4 standalone BusinessConnect seed (docs/api-contract.md § BusinessConnect). Day offsets (`d`) are relative to
// "today" when the mock store is built. Read only by src/lib/api (ESLint blocks it elsewhere).
//
// - biz_harbor: Harbor & Pine Cleaning, no camp, Business Team, two locations (Downtown and Marina), someone in every
//   role. Ama Osei (a Birch Hollow resident who owns the Osei household) manages Marina: she has a camp, a household
//   and a business, for the workspace switcher.
// - biz_lumen: Lumen Dental Studio, Business Starter trial, one location. Used for isolation checks: nobody at
//   Harbor & Pine can open it, and Jonas can't open Harbor & Pine.

import type { SeedPerson } from "./people";
import type { BusinessFeature, BusinessLimits, BusinessModule, BusinessPermission, BusinessPlanKey, BusinessRole, EmploymentKind, MemberStatus } from "@/lib/api/domains/businesses/types";

export const businessPlanCatalog: {
  key: BusinessPlanKey;
  name: string;
  monthlyMinor: number;
  annualMinor: number;
  trialDays: number;
  summary: string;
  limits: BusinessLimits;
  features: BusinessFeature[];
}[] = [
  {
    key: "starter",
    name: "Business Starter",
    monthlyMinor: 2900,
    annualMinor: 29000,
    trialDays: 14,
    summary: "Tasks, clients, bookings and team messaging for one location.",
    limits: { locations: 1, members: 5, managersPerLocation: 1 },
    features: ["tasks", "clients", "bookings", "messaging"],
  },
  {
    key: "team",
    name: "Business Team",
    monthlyMinor: 7900,
    annualMinor: 79000,
    trialDays: 14,
    summary: "Adds scheduling, timesheets, invoicing and reports, for up to 3 locations and 25 people.",
    limits: { locations: 3, members: 25, managersPerLocation: 1 },
    features: ["tasks", "clients", "bookings", "messaging", "scheduling", "timesheets", "invoicing", "reports"],
  },
  {
    key: "pro",
    name: "Business Pro",
    monthlyMinor: 14900,
    annualMinor: 149000,
    trialDays: 14,
    summary: "Adds inventory, automation, AI and several managers per location; up to 10 locations.",
    limits: { locations: 10, members: 100, managersPerLocation: null },
    features: ["tasks", "clients", "bookings", "messaging", "scheduling", "timesheets", "invoicing", "reports", "inventory", "automation", "ai", "multi_manager"],
  },
  {
    key: "enterprise",
    name: "Business Enterprise",
    monthlyMinor: 39900,
    annualMinor: 399000,
    trialDays: 14,
    summary: "Adds custom role permissions, integrations and consolidated reporting. No limits.",
    limits: { locations: null, members: null, managersPerLocation: null },
    features: [
      "tasks",
      "clients",
      "bookings",
      "messaging",
      "scheduling",
      "timesheets",
      "invoicing",
      "reports",
      "inventory",
      "automation",
      "ai",
      "multi_manager",
      "advanced_permissions",
      "integrations",
      "consolidated_reporting",
    ],
  },
];

/** What each role may do by default. Owner always has everything. Custom grids need Business Enterprise. */
export const defaultBusinessPermissions: Record<BusinessRole, BusinessPermission[]> = {
  owner: [
    "workspace.manage",
    "billing.manage",
    "members.manage",
    "roles.manage",
    "locations.manage",
    "team.view",
    "team.manage",
    "leave.approve",
    "performance.manage",
    "tasks.view",
    "tasks.manage",
    "clients.view",
    "clients.manage",
    "bookings.view",
    "bookings.manage",
    "schedule.view",
    "schedule.manage",
    "finance.view",
    "finance.manage",
    "reports.view",
    "messages.use",
    "inventory.view", "inventory.manage", "purchasing.approve", "documents.view", "documents.manage",
  ],
  admin: [
    "workspace.manage",
    "members.manage",
    "roles.manage",
    "locations.manage",
    "team.view",
    "team.manage",
    "leave.approve",
    "performance.manage",
    "tasks.view",
    "tasks.manage",
    "clients.view",
    "clients.manage",
    "bookings.view",
    "bookings.manage",
    "schedule.view",
    "schedule.manage",
    "finance.view",
    "reports.view",
    "messages.use",
    "inventory.view", "inventory.manage", "purchasing.approve", "documents.view", "documents.manage",
  ],
  manager: ["team.view", "team.manage", "leave.approve", "performance.manage", "tasks.view", "tasks.manage", "clients.view", "clients.manage", "bookings.view", "bookings.manage", "schedule.view", "schedule.manage", "reports.view", "messages.use", "inventory.view", "inventory.manage", "documents.view", "documents.manage"],
  employee: ["team.view", "tasks.view", "clients.view", "bookings.view", "schedule.view", "messages.use", "inventory.view", "documents.view"],
  contractor: ["tasks.view", "bookings.view", "schedule.view", "messages.use"],
  finance: ["team.view", "clients.view", "bookings.view", "finance.view", "finance.manage", "reports.view", "messages.use", "inventory.view", "purchasing.approve", "documents.view"],
  customer: ["portal.use"],
};

export const businessPeople: SeedPerson[] = [
  { id: "u_biz_hassan", name: "Hassan Al-Rashid", email: "hassan@harborpine.example", phone: "+971 4 555 0110", memberships: [], directoryVisible: false },
  { id: "u_biz_claire", name: "Claire Dubois", email: "claire@harborpine.example", memberships: [], directoryVisible: false },
  { id: "u_biz_marcus", name: "Marcus Lee", email: "marcus@harborpine.example", memberships: [], directoryVisible: false },
  { id: "u_biz_sofia", name: "Sofia Reyes", email: "sofia@harborpine.example", memberships: [], directoryVisible: false },
  { id: "u_biz_tomas", name: "Tomás Silva", email: "tomas.silva@contractor.example", memberships: [], directoryVisible: false },
  { id: "u_biz_priyanka", name: "Priyanka Nair", email: "priyanka@harborpine.example", memberships: [], directoryVisible: false },
  { id: "u_biz_olivia", name: "Olivia Grant", email: "olivia@grantdental.example", memberships: [], directoryVisible: false },
  { id: "u_biz_jonas", name: "Jonas Berg", email: "jonas@lumendental.example", memberships: [], directoryVisible: false },
  { id: "u_biz_yusra", name: "Yusra Haddad", email: "yusra@swiftcoaches.example", phone: "+971 4 555 0700", memberships: [], directoryVisible: false },
];

export type SeedBusiness = {
  id: string;
  slug: string;
  name: string;
  industry: string;
  timeZone: string;
  currency: string;
  createdD: number;
  plan: BusinessPlanKey;
  status: "trialing" | "active";
  interval: "monthly" | "annual";
  renewsD?: number;
  trialEndsD?: number;
  card?: { brand: string; last4: string; expMonth: number; expYear: number };
  invoices: number;
  modules: BusinessModule[];
};

export const seedBusinesses: SeedBusiness[] = [
  {
    id: "biz_harbor",
    slug: "harbor-pine",
    name: "Harbor & Pine Cleaning",
    industry: "Cleaning services",
    timeZone: "Asia/Dubai",
    currency: "AED",
    createdD: -420,
    plan: "pro",
    status: "active",
    interval: "monthly",
    renewsD: 12,
    card: { brand: "Visa", last4: "4242", expMonth: 9, expYear: 2028 },
    invoices: 6,
    modules: ["tasks", "clients", "bookings", "messaging", "scheduling", "timesheets", "invoicing", "reports", "inventory", "automation", "ai"],
  },
  {
    id: "biz_lumen",
    slug: "lumen-dental",
    name: "Lumen Dental Studio",
    industry: "Health clinic",
    timeZone: "Europe/London",
    currency: "GBP",
    createdD: -5,
    plan: "starter",
    status: "trialing",
    interval: "monthly",
    trialEndsD: 9,
    invoices: 0,
    modules: ["tasks", "clients", "bookings"],
  },
  {
    id: "biz_swift",
    slug: "swift-coaches",
    name: "Swift Coaches",
    industry: "Transport",
    timeZone: "Asia/Dubai",
    currency: "AED",
    createdD: -260,
    plan: "team",
    status: "active",
    interval: "annual",
    renewsD: 140,
    card: { brand: "Mastercard", last4: "5100", expMonth: 3, expYear: 2029 },
    invoices: 1,
    modules: ["tasks", "clients", "bookings", "messaging", "scheduling", "timesheets", "invoicing"],
  },
];

export const seedLocations: { id: string; businessId: string; name: string; address: string; city: string; timeZone: string }[] = [
  { id: "loc_hp_downtown", businessId: "biz_harbor", name: "Downtown", address: "Office 1204, Emaar Square Building 3", city: "Dubai", timeZone: "Asia/Dubai" },
  { id: "loc_hp_marina", businessId: "biz_harbor", name: "Marina", address: "Shop 8, Marina Walk", city: "Dubai", timeZone: "Asia/Dubai" },
  { id: "loc_sw_depot", businessId: "biz_swift", name: "Al Quoz depot", address: "Warehouse 9, Street 18", city: "Dubai", timeZone: "Asia/Dubai" },
  { id: "loc_lu_clerkenwell", businessId: "biz_lumen", name: "Clerkenwell", address: "41 St John Street", city: "London", timeZone: "Europe/London" },
];

const BOTH = ["loc_hp_downtown", "loc_hp_marina"];
const DT = ["loc_hp_downtown"];
const MA = ["loc_hp_marina"];

export type SeedMember = {
  id: string;
  businessId: string;
  personId?: string;
  name: string;
  email: string;
  phone?: string;
  jobTitle: string;
  role: BusinessRole;
  employment: EmploymentKind;
  status: MemberStatus;
  locationIds: string[];
  startD: number;
  clientId?: string;
  emergencyContact?: string;
};

export const seedMembers: SeedMember[] = [
  { id: "m_hp_hassan", businessId: "biz_harbor", personId: "u_biz_hassan", name: "Hassan Al-Rashid", email: "hassan@harborpine.example", phone: "+971 4 555 0110", jobTitle: "Founder", role: "owner", employment: "full_time", status: "active", locationIds: BOTH, startD: -420 },
  { id: "m_hp_claire", businessId: "biz_harbor", personId: "u_biz_claire", name: "Claire Dubois", email: "claire@harborpine.example", jobTitle: "Operations lead", role: "admin", employment: "full_time", status: "active", locationIds: BOTH, startD: -390 },
  { id: "m_hp_marcus", businessId: "biz_harbor", personId: "u_biz_marcus", name: "Marcus Lee", email: "marcus@harborpine.example", jobTitle: "Site manager, Downtown", role: "manager", employment: "full_time", status: "active", locationIds: DT, startD: -300, emergencyContact: "Grace Lee, +971 50 555 0182" },
  { id: "m_hp_ama", businessId: "biz_harbor", personId: "u_ama", name: "Ama Osei", email: "ama.osei@birch.example", jobTitle: "Site manager, Marina", role: "manager", employment: "part_time", status: "active", locationIds: MA, startD: -120 },
  { id: "m_hp_sofia", businessId: "biz_harbor", personId: "u_biz_sofia", name: "Sofia Reyes", email: "sofia@harborpine.example", jobTitle: "Cleaning technician", role: "employee", employment: "full_time", status: "active", locationIds: DT, startD: -40, emergencyContact: "Luis Reyes, +971 55 555 0147" },
  { id: "m_hp_tomas", businessId: "biz_harbor", personId: "u_biz_tomas", name: "Tomás Silva", email: "tomas.silva@contractor.example", jobTitle: "Window specialist", role: "contractor", employment: "contract", status: "active", locationIds: BOTH, startD: -200 },
  { id: "m_hp_priyanka", businessId: "biz_harbor", personId: "u_biz_priyanka", name: "Priyanka Nair", email: "priyanka@harborpine.example", jobTitle: "Finance officer", role: "finance", employment: "part_time", status: "active", locationIds: BOTH, startD: -350 },
  { id: "m_hp_olivia", businessId: "biz_harbor", personId: "u_biz_olivia", name: "Olivia Grant", email: "olivia@grantdental.example", jobTitle: "Client, Grant Dental Group", role: "customer", employment: "client", status: "active", locationIds: DT, startD: -180, clientId: "cl_hp_grant" },
  { id: "m_hp_rafael", businessId: "biz_harbor", name: "Rafael Costa", email: "rafael@harborpine.example", jobTitle: "Cleaning technician", role: "employee", employment: "full_time", status: "active", locationIds: DT, startD: -260 },
  { id: "m_hp_ahmed", businessId: "biz_harbor", name: "Ahmed Karim", email: "ahmed@harborpine.example", jobTitle: "Senior technician", role: "employee", employment: "full_time", status: "on_leave", locationIds: MA, startD: -330 },
  { id: "m_hp_lina", businessId: "biz_harbor", name: "Lina Haddad", email: "lina@harborpine.example", jobTitle: "Cleaning technician", role: "employee", employment: "part_time", status: "active", locationIds: MA, startD: -90 },
  { id: "m_hp_mei", businessId: "biz_harbor", name: "Mei Tan", email: "mei.tan@example.com", jobTitle: "Cleaning technician", role: "employee", employment: "part_time", status: "invited", locationIds: MA, startD: 3 },
  { id: "m_hp_owen", businessId: "biz_harbor", name: "Owen Price", email: "owen@harborpine.example", jobTitle: "Driver", role: "employee", employment: "full_time", status: "ended", locationIds: DT, startD: -400 },
  { id: "m_sw_yusra", businessId: "biz_swift", personId: "u_biz_yusra", name: "Yusra Haddad", email: "yusra@swiftcoaches.example", phone: "+971 4 555 0700", jobTitle: "Owner and fleet manager", role: "owner", employment: "full_time", status: "active", locationIds: ["loc_sw_depot"], startD: -260 },
  { id: "m_sw_bilal", businessId: "biz_swift", name: "Bilal Ahmed", email: "bilal@swiftcoaches.example", jobTitle: "Driver", role: "employee", employment: "full_time", status: "active", locationIds: ["loc_sw_depot"], startD: -240 },
  { id: "m_sw_joseph", businessId: "biz_swift", name: "Joseph Mensah", email: "joseph.m@swiftcoaches.example", jobTitle: "Driver", role: "employee", employment: "full_time", status: "active", locationIds: ["loc_sw_depot"], startD: -180 },
  { id: "m_sw_irina", businessId: "biz_swift", name: "Irina Popescu", email: "irina@swiftcoaches.example", jobTitle: "Driver", role: "employee", employment: "part_time", status: "active", locationIds: ["loc_sw_depot"], startD: -60 },
  { id: "m_lu_jonas", businessId: "biz_lumen", personId: "u_biz_jonas", name: "Jonas Berg", email: "jonas@lumendental.example", jobTitle: "Principal dentist", role: "owner", employment: "full_time", status: "active", locationIds: ["loc_lu_clerkenwell"], startD: -5 },
  { id: "m_lu_alice", businessId: "biz_lumen", name: "Alice Ward", email: "alice@lumendental.example", jobTitle: "Dental nurse", role: "employee", employment: "full_time", status: "active", locationIds: ["loc_lu_clerkenwell"], startD: -4 },
  { id: "m_lu_sam", businessId: "biz_lumen", name: "Sam Patel", email: "sam.patel@example.com", jobTitle: "Receptionist", role: "employee", employment: "part_time", status: "invited", locationIds: ["loc_lu_clerkenwell"], startD: 2 },
];

export const ONBOARDING_TEMPLATE = ["Contract signed", "ID and right to work checked", "Uniform and kit issued", "Health and safety induction", "App login set up", "Shadow shift completed"];

/** Onboarding items done, by member (index into ONBOARDING_TEMPLATE). Members not listed have everything done. */
export const seedOnboardingDone: Record<string, number[]> = {
  m_hp_sofia: [0, 1, 2, 4],
  m_hp_lina: [0, 1, 2, 3, 4],
  m_hp_mei: [],
  m_lu_alice: [0, 1],
  m_lu_sam: [],
};

export const seedTraining: { memberId: string; course: string; status: "assigned" | "in_progress" | "completed" | "overdue"; dueD?: number; completedD?: number }[] = [
  { memberId: "m_hp_sofia", course: "Health and safety induction", status: "in_progress", dueD: 6 },
  { memberId: "m_hp_sofia", course: "Chemical handling (COSHH)", status: "assigned", dueD: 20 },
  { memberId: "m_hp_sofia", course: "Customer service basics", status: "completed", completedD: -30 },
  { memberId: "m_hp_rafael", course: "Chemical handling (COSHH)", status: "overdue", dueD: -4 },
  { memberId: "m_hp_rafael", course: "Health and safety induction", status: "completed", completedD: -250 },
  { memberId: "m_hp_lina", course: "Health and safety induction", status: "completed", completedD: -80 },
  { memberId: "m_hp_ahmed", course: "Team leadership", status: "in_progress", dueD: 30 },
  { memberId: "m_hp_tomas", course: "Working at height", status: "completed", completedD: -150 },
  { memberId: "m_hp_marcus", course: "Team leadership", status: "completed", completedD: -100 },
  { memberId: "m_hp_ama", course: "Team leadership", status: "in_progress", dueD: 14 },
  { memberId: "m_lu_alice", course: "Infection control", status: "assigned", dueD: 10 },
];

export const seedDocuments: { memberId: string; name: string; kind: "contract" | "id" | "certificate" | "policy" | "other"; d: number; expiresD?: number }[] = [
  { memberId: "m_hp_sofia", name: "Employment contract.pdf", kind: "contract", d: -40 },
  { memberId: "m_hp_sofia", name: "Emirates ID.jpg", kind: "id", d: -40, expiresD: 400 },
  { memberId: "m_hp_rafael", name: "Employment contract.pdf", kind: "contract", d: -260 },
  { memberId: "m_hp_rafael", name: "Residence visa.pdf", kind: "id", d: -260, expiresD: 21 },
  { memberId: "m_hp_tomas", name: "Contractor agreement.pdf", kind: "contract", d: -200, expiresD: 165 },
  { memberId: "m_hp_tomas", name: "Working at height certificate.pdf", kind: "certificate", d: -150, expiresD: 210 },
  { memberId: "m_hp_ahmed", name: "Employment contract.pdf", kind: "contract", d: -330 },
  { memberId: "m_hp_marcus", name: "Employment contract.pdf", kind: "contract", d: -300 },
  { memberId: "m_hp_lina", name: "Part-time contract.pdf", kind: "contract", d: -90 },
];

export const seedLeave: { id: string; memberId: string; kind: "annual" | "sick" | "unpaid" | "other"; fromD: number; toD: number; status: "pending" | "approved" | "declined"; note?: string }[] = [
  { id: "lv_hp_1", memberId: "m_hp_ahmed", kind: "annual", fromD: -2, toD: 5, status: "approved", note: "Family visit" },
  { id: "lv_hp_2", memberId: "m_hp_sofia", kind: "annual", fromD: 8, toD: 10, status: "pending", note: "Sister's wedding" },
  { id: "lv_hp_3", memberId: "m_hp_rafael", kind: "sick", fromD: -1, toD: -1, status: "pending", note: "Doctor's note attached at the office" },
  { id: "lv_hp_4", memberId: "m_hp_lina", kind: "annual", fromD: 20, toD: 24, status: "pending" },
  { id: "lv_hp_5", memberId: "m_hp_sofia", kind: "sick", fromD: -21, toD: -21, status: "approved" },
  { id: "lv_lu_1", memberId: "m_lu_alice", kind: "annual", fromD: 30, toD: 31, status: "pending" },
];

export const seedReviews: { memberId: string; period: string; rating: 1 | 2 | 3 | 4 | 5; summary: string; reviewer: string; d: number }[] = [
  { memberId: "m_hp_rafael", period: "Q3", rating: 4, summary: "Reliable on the Downtown office contracts; clients ask for him by name.", reviewer: "Marcus Lee", d: -75 },
  { memberId: "m_hp_ahmed", period: "Q3", rating: 5, summary: "Trained two new starters and covered the Marina launch weekend.", reviewer: "Ama Osei", d: -70 },
  { memberId: "m_hp_lina", period: "Q3", rating: 3, summary: "Good quality; needs to log jobs on time.", reviewer: "Ama Osei", d: -68 },
  { memberId: "m_hp_marcus", period: "H1", rating: 4, summary: "Kept Downtown fully staffed through the summer.", reviewer: "Claire Dubois", d: -160 },
];

export const seedGoals: { memberId: string; title: string; progress: number; dueD?: number }[] = [
  { memberId: "m_hp_sofia", title: "Finish induction training", progress: 50, dueD: 6 },
  { memberId: "m_hp_rafael", title: "Lead the Bay Square contract", progress: 70, dueD: 45 },
  { memberId: "m_hp_lina", title: "Log every job the same day", progress: 40, dueD: 30 },
  { memberId: "m_hp_ama", title: "Grow Marina to 40 bookings a week", progress: 65, dueD: 60 },
];

export const seedClients: { id: string; businessId: string; name: string; contact: string; email: string; phone?: string; locationId: string; status: "active" | "lead" | "inactive" }[] = [
  { id: "cl_hp_grant", businessId: "biz_harbor", name: "Grant Dental Group", contact: "Olivia Grant", email: "olivia@grantdental.example", phone: "+971 4 555 0191", locationId: "loc_hp_downtown", status: "active" },
  { id: "cl_hp_bay", businessId: "biz_harbor", name: "Bay Square Offices", contact: "Karan Mehta", email: "facilities@baysquare.example", locationId: "loc_hp_downtown", status: "active" },
  { id: "cl_hp_atlas", businessId: "biz_harbor", name: "Atlas Co-working", contact: "Dana Fox", email: "dana@atlascowork.example", locationId: "loc_hp_downtown", status: "active" },
  { id: "cl_hp_noor", businessId: "biz_harbor", name: "Noor Apartments", contact: "Samira Aziz", email: "samira@noorapts.example", locationId: "loc_hp_marina", status: "active" },
  { id: "cl_hp_yacht", businessId: "biz_harbor", name: "Marina Yacht Club", contact: "Peter Hale", email: "peter@myc.example", locationId: "loc_hp_marina", status: "active" },
  { id: "cl_hp_cafe", businessId: "biz_harbor", name: "Seaside Café", contact: "Rui Santos", email: "rui@seasidecafe.example", locationId: "loc_hp_marina", status: "active" },
  { id: "cl_hp_villa", businessId: "biz_harbor", name: "Palm Villa 17", contact: "Elena Novak", email: "elena.novak@example.com", locationId: "loc_hp_marina", status: "lead" },
  { id: "cl_hp_gym", businessId: "biz_harbor", name: "Pulse Gym", contact: "Omar Said", email: "omar@pulsegym.example", locationId: "loc_hp_downtown", status: "inactive" },
  { id: "cl_lu_1", businessId: "biz_lumen", name: "Harriet Cole", contact: "Harriet Cole", email: "harriet.cole@example.com", locationId: "loc_lu_clerkenwell", status: "active" },
  { id: "cl_lu_2", businessId: "biz_lumen", name: "Daniel Price", contact: "Daniel Price", email: "d.price@example.com", locationId: "loc_lu_clerkenwell", status: "active" },
];

/** Services offered, with a duration in minutes and a price in minor units, per business. */
export const seedServices: Record<string, { name: string; minutes: number; priceMinor: number }[]> = {
  biz_harbor: [
    { name: "Office deep clean", minutes: 180, priceMinor: 95000 },
    { name: "Apartment clean", minutes: 120, priceMinor: 42000 },
    { name: "Window cleaning", minutes: 90, priceMinor: 38000 },
    { name: "Kitchen degrease", minutes: 120, priceMinor: 56000 },
  ],
  biz_swift: [
    { name: "School route (monthly)", minutes: 60, priceMinor: 1400000 },
    { name: "Coach hire (half day)", minutes: 240, priceMinor: 120000 },
  ],
  biz_lumen: [
    { name: "Check-up", minutes: 30, priceMinor: 6500 },
    { name: "Hygienist clean", minutes: 45, priceMinor: 8500 },
  ],
};

/**
 * Bookings for 14 days back and 7 days ahead are generated from this pattern so the dashboard's week chart and
 * "today" always have data. [day offset, hour, client, service index, staff member, status override]
 */
export const seedBookingPattern: [number, number, string, number, string | null, ("requested" | "cancelled")?][] = [
  [0, 8, "cl_hp_bay", 0, "m_hp_rafael"],
  [0, 10, "cl_hp_grant", 2, "m_hp_tomas"],
  [0, 13, "cl_hp_noor", 1, "m_hp_lina"],
  [0, 15, "cl_hp_cafe", 3, null, "requested"],
  [1, 9, "cl_hp_atlas", 0, "m_hp_sofia"],
  [1, 14, "cl_hp_yacht", 2, "m_hp_tomas"],
  [2, 8, "cl_hp_grant", 0, "m_hp_rafael"],
  [2, 11, "cl_hp_villa", 1, null, "requested"],
  [3, 10, "cl_hp_noor", 1, "m_hp_lina"],
  [4, 9, "cl_hp_bay", 3, "m_hp_sofia"],
  [5, 12, "cl_hp_cafe", 3, "m_hp_lina"],
  [7, 9, "cl_hp_grant", 0, "m_hp_rafael"],
  [-1, 9, "cl_hp_bay", 0, "m_hp_rafael"],
  [-1, 13, "cl_hp_yacht", 2, "m_hp_tomas"],
  [-2, 10, "cl_hp_noor", 1, "m_hp_lina"],
  [-2, 15, "cl_hp_atlas", 0, "m_hp_sofia"],
  [-3, 9, "cl_hp_grant", 2, "m_hp_tomas"],
  [-3, 12, "cl_hp_cafe", 3, "m_hp_lina", "cancelled"],
  [-4, 8, "cl_hp_bay", 0, "m_hp_rafael"],
  [-5, 11, "cl_hp_noor", 1, "m_hp_ahmed"],
  [-6, 9, "cl_hp_atlas", 0, "m_hp_sofia"],
  [-7, 10, "cl_hp_grant", 0, "m_hp_rafael"],
  [-8, 14, "cl_hp_yacht", 2, "m_hp_tomas"],
  [-10, 9, "cl_hp_bay", 3, "m_hp_rafael"],
  [-12, 13, "cl_hp_noor", 1, "m_hp_ahmed"],
  [-14, 10, "cl_hp_atlas", 0, "m_hp_sofia"],
  [0, 10, "cl_lu_1", 0, "m_lu_alice"],
  [1, 11, "cl_lu_2", 1, "m_lu_alice"],
];

export type SeedTask = {
  id: string;
  businessId: string;
  title: string;
  locationId: string;
  assigneeId?: string;
  dueD?: number;
  priority: "low" | "normal" | "high";
  status: "open" | "in_progress" | "review" | "done";
  clientId?: string;
  projectId?: string;
  description?: string;
  requiresApproval?: boolean;
  /** Checklist labels; a leading "x " marks the item done. */
  checklist?: string[];
  /** Sent back by a manager: [by, note]. */
  returned?: [string, string];
};
export const seedTasks: SeedTask[] = [
  { id: "tk_hp_1", businessId: "biz_harbor", title: "Restock cleaning trolley 2", locationId: "loc_hp_downtown", assigneeId: "m_hp_sofia", dueD: 0, priority: "normal", status: "open" },
  { id: "tk_hp_2", businessId: "biz_harbor", title: "Quote Palm Villa 17 move-out clean", locationId: "loc_hp_marina", assigneeId: "m_hp_ama", dueD: 1, priority: "high", status: "open", clientId: "cl_hp_villa" },
  { id: "tk_hp_3", businessId: "biz_harbor", title: "Service the floor scrubber", locationId: "loc_hp_downtown", assigneeId: "m_hp_rafael", dueD: -2, priority: "high", status: "in_progress" },
  { id: "tk_hp_4", businessId: "biz_harbor", title: "Send Bay Square monthly report", locationId: "loc_hp_downtown", assigneeId: "m_hp_marcus", dueD: 2, priority: "normal", status: "open", clientId: "cl_hp_bay" },
  { id: "tk_hp_5", businessId: "biz_harbor", title: "Check window rope access kit", locationId: "loc_hp_marina", assigneeId: "m_hp_tomas", dueD: 3, priority: "normal", status: "open" },
  { id: "tk_hp_6", businessId: "biz_harbor", title: "Order microfibre cloths", locationId: "loc_hp_marina", assigneeId: "m_hp_lina", dueD: -1, priority: "low", status: "open" },
  { id: "tk_hp_7", businessId: "biz_harbor", title: "Chase Pulse Gym about renewing", locationId: "loc_hp_downtown", assigneeId: "m_hp_claire", dueD: 5, priority: "low", status: "open", clientId: "cl_hp_gym" },
  { id: "tk_hp_8", businessId: "biz_harbor", title: "Update chemical safety sheets", locationId: "loc_hp_downtown", assigneeId: "m_hp_marcus", dueD: -6, priority: "normal", status: "done" },
  { id: "tk_hp_9", businessId: "biz_harbor", title: "Train Lina on the new booking flow", locationId: "loc_hp_marina", assigneeId: "m_hp_ama", dueD: -3, priority: "normal", status: "done" },
  { id: "tk_hp_10", businessId: "biz_harbor", title: "Collect keys from Noor Apartments", locationId: "loc_hp_marina", dueD: 0, priority: "normal", status: "open", clientId: "cl_hp_noor" },
  { id: "tk_hp_11", businessId: "biz_harbor", title: "Reconcile October invoices", locationId: "loc_hp_downtown", assigneeId: "m_hp_priyanka", dueD: 4, priority: "high", status: "in_progress" },
  { id: "tk_hp_12", businessId: "biz_harbor", title: "Replace vacuum filters", locationId: "loc_hp_downtown", assigneeId: "m_hp_rafael", dueD: -9, priority: "low", status: "done" },
  { id: "tk_lu_1", businessId: "biz_lumen", title: "Order gloves and masks", locationId: "loc_lu_clerkenwell", assigneeId: "m_lu_alice", dueD: 2, priority: "normal", status: "open" },
  // Project: Bay Square quarterly deep clean (Downtown).
  { id: "tk_hp_p1", businessId: "biz_harbor", projectId: "pj_hp_bay", title: "Walk-through with Bay Square facilities", locationId: "loc_hp_downtown", assigneeId: "m_hp_marcus", dueD: -4, priority: "normal", status: "done", clientId: "cl_hp_bay" },
  { id: "tk_hp_p2", businessId: "biz_harbor", projectId: "pj_hp_bay", title: "Strip and reseal lobby floor", locationId: "loc_hp_downtown", assigneeId: "m_hp_rafael", dueD: 3, priority: "high", status: "in_progress", clientId: "cl_hp_bay", requiresApproval: true, description: "Night work only. Cordon off the lifts side first.", checklist: ["x Move furniture to storage", "x Strip old sealant", "Two coats of sealant", "Return furniture"] },
  { id: "tk_hp_p3", businessId: "biz_harbor", projectId: "pj_hp_bay", title: "Deep clean washrooms, floors 1 to 4", locationId: "loc_hp_downtown", assigneeId: "m_hp_sofia", dueD: 1, priority: "normal", status: "review", clientId: "cl_hp_bay", requiresApproval: true, checklist: ["x Descale fixtures", "x Regrout check", "x Restock dispensers"] },
  { id: "tk_hp_p4", businessId: "biz_harbor", projectId: "pj_hp_bay", title: "Clean atrium glass", locationId: "loc_hp_downtown", assigneeId: "m_hp_tomas", dueD: 6, priority: "normal", status: "open", clientId: "cl_hp_bay", requiresApproval: true },
  { id: "tk_hp_p5", businessId: "biz_harbor", projectId: "pj_hp_bay", title: "Send before and after photos", locationId: "loc_hp_downtown", assigneeId: "m_hp_marcus", dueD: 8, priority: "low", status: "open", clientId: "cl_hp_bay" },
  // Project: Palm Villa move-out cleans (Marina).
  { id: "tk_hp_p6", businessId: "biz_harbor", projectId: "pj_hp_villa", title: "Inventory check with the landlord", locationId: "loc_hp_marina", assigneeId: "m_hp_ama", dueD: -1, priority: "normal", status: "done", clientId: "cl_hp_villa" },
  { id: "tk_hp_p7", businessId: "biz_harbor", projectId: "pj_hp_villa", title: "Kitchen and appliances", locationId: "loc_hp_marina", assigneeId: "m_hp_lina", dueD: 2, priority: "high", status: "in_progress", clientId: "cl_hp_villa", requiresApproval: true, returned: ["Ama Osei", "Oven door glass still streaky. Please redo."], checklist: ["x Oven", "Oven door glass", "x Fridge", "x Extractor hood"] },
  { id: "tk_hp_p8", businessId: "biz_harbor", projectId: "pj_hp_villa", title: "Balcony and outdoor windows", locationId: "loc_hp_marina", assigneeId: "m_hp_tomas", dueD: 4, priority: "normal", status: "open", clientId: "cl_hp_villa", requiresApproval: true },
  { id: "tk_hp_p9", businessId: "biz_harbor", projectId: "pj_hp_villa", title: "Final inspection and key handover", locationId: "loc_hp_marina", assigneeId: "m_hp_ama", dueD: 9, priority: "normal", status: "open", clientId: "cl_hp_villa" },
];

export const seedProjects: { id: string; businessId: string; name: string; description: string; locationId: string; clientId?: string; leadId: string; dueD: number; status: "active" | "on_hold" | "done" }[] = [
  { id: "pj_hp_bay", businessId: "biz_harbor", name: "Bay Square quarterly deep clean", description: "Lobby floor, washrooms and atrium glass, done out of hours.", locationId: "loc_hp_downtown", clientId: "cl_hp_bay", leadId: "m_hp_marcus", dueD: 10, status: "active" },
  { id: "pj_hp_villa", businessId: "biz_harbor", name: "Palm Villa 17 move-out clean", description: "End-of-tenancy clean to the landlord's checklist.", locationId: "loc_hp_marina", clientId: "cl_hp_villa", leadId: "m_hp_ama", dueD: 9, status: "active" },
];

/** Recurring checklists. Weekdays: 0 = Sunday … 6 = Saturday. `lastD`: the latest run's due date offset. */
export const seedRecurring: { id: string; businessId: string; title: string; locationId: string; assigneeId?: string; items: string[]; every: "day" | "week" | "month"; weekdays?: number[]; dayOfMonth?: number; requiresApproval: boolean; active: boolean }[] = [
  { id: "rc_hp_van", businessId: "biz_harbor", title: "Van and kit check", locationId: "loc_hp_downtown", assigneeId: "m_hp_rafael", items: ["Fuel above a quarter", "Chemicals sealed and labelled", "First aid kit complete", "Vacuum bags spare"], every: "week", weekdays: [1, 2, 3, 4, 5], requiresApproval: false, active: true },
  { id: "rc_hp_audit", businessId: "biz_harbor", title: "Weekly equipment audit", locationId: "loc_hp_marina", assigneeId: "m_hp_lina", items: ["Count microfibre cloths", "Check ladder tags", "Test floor scrubber", "Log anything broken"], every: "week", weekdays: [5], requiresApproval: true, active: true },
  { id: "rc_hp_coshh", businessId: "biz_harbor", title: "Monthly chemical safety review", locationId: "loc_hp_downtown", assigneeId: "m_hp_marcus", items: ["Safety sheets up to date", "Storage cupboard locked", "Spill kit stocked"], every: "month", dayOfMonth: 1, requiresApproval: false, active: false },
];

/**
 * Client invoices for the last six months, generated per month from this list: [client, month offset (0 = this
 * month), amount minor, status]. Paid invoices feed the revenue chart.
 */
export const seedClientInvoices: [string, number, number, "draft" | "sent" | "paid" | "overdue" | "void"][] = [
  ["cl_hp_bay", 0, 380000, "draft"],
  ["cl_hp_grant", 0, 285000, "sent"],
  ["cl_hp_noor", 0, 168000, "paid"],
  ["cl_hp_yacht", 0, 152000, "sent"],
  ["cl_hp_bay", -1, 380000, "paid"],
  ["cl_hp_grant", -1, 285000, "overdue"],
  ["cl_hp_atlas", -1, 190000, "paid"],
  ["cl_hp_noor", -1, 168000, "paid"],
  ["cl_hp_cafe", -1, 112000, "overdue"],
  ["cl_hp_bay", -2, 380000, "paid"],
  ["cl_hp_grant", -2, 285000, "paid"],
  ["cl_hp_atlas", -2, 190000, "paid"],
  ["cl_hp_yacht", -2, 114000, "paid"],
  ["cl_hp_bay", -3, 342000, "paid"],
  ["cl_hp_grant", -3, 285000, "paid"],
  ["cl_hp_noor", -3, 126000, "paid"],
  ["cl_hp_gym", -3, 98000, "void"],
  ["cl_hp_bay", -4, 342000, "paid"],
  ["cl_hp_grant", -4, 247000, "paid"],
  ["cl_hp_atlas", -4, 152000, "paid"],
  ["cl_hp_bay", -5, 304000, "paid"],
  ["cl_hp_gym", -5, 98000, "paid"],
  ["cl_hp_grant", -5, 209000, "paid"],
];

/** Shifts are generated for every active staff member with a pattern: weekdays (Mon–Sat) 8:00 to 16:00, contractors 9 to 13. */
export const SHIFT_DAYS_BACK = 14;
export const SHIFT_DAYS_AHEAD = 21;

/** Each business's scheduling rules (data-driven: the schedule, swaps and timesheets all check them). */
export const seedScheduleRules: Record<string, { maxHoursPerDay: number; maxHoursPerWeek: number; overtimeAfterHours: number; minRestHours: number; minStaffPerDay: number; openDays: number[]; lateAfterMinutes: number }> = {
  biz_harbor: { maxHoursPerDay: 10, maxHoursPerWeek: 48, overtimeAfterHours: 40, minRestHours: 11, minStaffPerDay: 2, openDays: [1, 2, 3, 4, 5], lateAfterMinutes: 10 },
  biz_swift: { maxHoursPerDay: 10, maxHoursPerWeek: 48, overtimeAfterHours: 45, minRestHours: 11, minStaffPerDay: 2, openDays: [1, 2, 3, 4, 5, 6], lateAfterMinutes: 5 },
  biz_lumen: { maxHoursPerDay: 9, maxHoursPerWeek: 40, overtimeAfterHours: 37.5, minRestHours: 11, minStaffPerDay: 1, openDays: [1, 2, 3, 4, 5], lateAfterMinutes: 5 },
};

/** Location check-in codes (the QR on the poster at each site). */
export const seedCheckInCodes: Record<string, string> = { loc_hp_downtown: "HP-DT-7Q4K", loc_hp_marina: "HP-MA-3W9R", loc_lu_clerkenwell: "LU-CK-5T2M", loc_sw_depot: "SW-AQ-8L2P" };

/**
 * The schedule's history, seeded with approved changes and one blocked attempt: [minutes ago, by, kind, summary].
 * The blocked one is the conflict the rules stopped (a shift on approved leave).
 */
export const seedScheduleHistory: [number, string, "shift_added" | "shift_changed" | "swap_approved" | "timesheet_approved" | "blocked", string][] = [
  [60 * 26, "Marcus Lee", "blocked", "Blocked: a shift for Ahmed Karim at Marina. Ahmed is on approved annual leave that day."],
  [60 * 27, "Ama Osei", "shift_changed", "Lina Haddad's Wednesday shift moved to Marina, 08:00–16:00."],
  [60 * 50, "Claire Dubois", "timesheet_approved", "Approved Lina Haddad's timesheet for last week."],
  [60 * 75, "Marcus Lee", "swap_approved", "Rafael Costa took Sofia Reyes's Tuesday shift (Downtown)."],
  [60 * 96, "Claire Dubois", "shift_added", "Added Tomás Silva, Thursday 09:00–13:00 at Downtown."],
];

/** Timesheets by member for last week: status (missing = still open). Ama's and Marcus's include overtime. */
export const seedTimesheetStatus: Record<string, "submitted" | "approved"> = { m_hp_rafael: "approved", m_hp_sofia: "submitted", m_hp_marcus: "submitted", m_hp_lina: "approved", m_hp_ama: "approved", m_hp_tomas: "submitted" };
/** Minutes late for a clock-in, by [member, day offset]. */
export const seedLateClockIns: [string, number, number][] = [
  ["m_hp_rafael", -3, 18],
  ["m_hp_lina", -5, 12],
];

export const seedThreads: { id: string; businessId: string; title: string; kind: "location" | "group" | "channel" | "direct"; description?: string; locationId?: string; memberIds: string[] }[] = [
  { id: "th_hp_news", businessId: "biz_harbor", title: "Announcements", kind: "channel", description: "News from the office. Managers post; everyone reads.", memberIds: [] },
  { id: "th_hp_safety", businessId: "biz_harbor", title: "Health and safety", kind: "channel", description: "Safety sheets, incidents and reminders.", memberIds: [] },
  { id: "th_hp_downtown", businessId: "biz_harbor", title: "Downtown team", kind: "location", locationId: "loc_hp_downtown", memberIds: [] },
  { id: "th_hp_marina", businessId: "biz_harbor", title: "Marina team", kind: "location", locationId: "loc_hp_marina", memberIds: [] },
  { id: "th_hp_windows", businessId: "biz_harbor", title: "Window crew", kind: "group", description: "High-level and rope access jobs.", memberIds: ["m_hp_tomas", "m_hp_marcus", "m_hp_ama", "m_hp_rafael"] },
  { id: "th_hp_ops", businessId: "biz_harbor", title: "Hassan and Claire", kind: "direct", memberIds: ["m_hp_hassan", "m_hp_claire"] },
  { id: "th_hp_fin", businessId: "biz_harbor", title: "Hassan and Priyanka", kind: "direct", memberIds: ["m_hp_hassan", "m_hp_priyanka"] },
  { id: "th_lu_team", businessId: "biz_lumen", title: "Clerkenwell team", kind: "location", locationId: "loc_lu_clerkenwell", memberIds: [] },
];

/** [thread, from member, minutes ago, body]. Messages newer than a member's last read count as unread. */
export const seedMessages: [string, string, number, string][] = [
  ["th_hp_downtown", "m_hp_marcus", 260, "Bay Square asked us to start at 8 sharp tomorrow, the lobby opens early."],
  ["th_hp_downtown", "m_hp_rafael", 210, "Got it. I'll take the scrubber in the van tonight."],
  ["th_hp_downtown", "m_hp_sofia", 45, "Trolley 2 is low on glass cleaner, adding it to the order."],
  ["th_hp_marina", "m_hp_ama", 300, "Noor Apartments keys are at reception from 9."],
  ["th_hp_marina", "m_hp_lina", 95, "Seaside Café wants the kitchen done after closing. Can someone cover 15:00?"],
  ["th_hp_ops", "m_hp_claire", 120, "Mei starts on Monday, her kit is ready. Can you approve Sofia's leave when you have a minute?"],
  ["th_hp_ops", "m_hp_claire", 30, "Also, Rafael's visa renewal is due in three weeks."],
  ["th_hp_fin", "m_hp_priyanka", 75, "Grant Dental's October invoice is overdue. I've sent a reminder."],
  ["th_lu_team", "m_lu_alice", 40, "Glove order needs approving."],
  ["th_hp_news", "m_hp_claire", 1500, "Welcome Mei Tan, who joins Marina on Monday. Say hello when you see her."],
  ["th_hp_windows", "m_hp_marcus", 400, "Bay Square atrium is booked for next week. Tomás, can you lead?"],
  ["th_hp_windows", "m_hp_tomas", 380, "Yes. I'll bring the long poles. Rafael, can you help on the day?"],
  ["th_hp_windows", "m_hp_rafael", 50, "Count me in."],
];

/**
 * Messages with files, voice notes or polls: [thread, from member, minutes ago, body, extra]. Voice notes and files are
 * placeholders in mock mode (no real audio or PDF bytes).
 */
export const seedRichMessages: [string, string, number, string, { file?: { name: string; kind: "file" | "audio" | "image"; size: number; durationSeconds?: number }; poll?: { question: string; options: [string, string[]][]; multiple: boolean } }][] = [
  ["th_hp_safety", "m_hp_marcus", 2900, "Updated chemical safety sheets. Read before your next shift, please.", { file: { name: "Chemical safety sheets.pdf", kind: "file", size: 482_000 } }],
  ["th_hp_windows", "m_hp_tomas", 360, "", { file: { name: "Voice note", kind: "audio", size: 48_000, durationSeconds: 14 } }],
  ["th_hp_news", "m_hp_hassan", 240, "End-of-year team dinner on the 28th. Pick a place by Friday.", { poll: { question: "Where should we go for the team dinner?", options: [["Al Fanar", ["m_hp_claire", "m_hp_rafael", "m_hp_lina"]], ["Ravi Restaurant", ["m_hp_sofia", "m_hp_marcus"]], ["Pierchic", ["m_hp_priyanka"]]], multiple: false } }],
];

/** Minutes ago each member last read each thread (missing = never read the seeded messages). */
export const seedLastRead: Record<string, Record<string, number>> = {
  m_hp_hassan: { th_hp_downtown: 200, th_hp_marina: 400 },
  m_hp_claire: { th_hp_downtown: 10, th_hp_marina: 10, th_hp_ops: 0 },
  m_hp_marcus: { th_hp_downtown: 100 },
  m_hp_ama: { th_hp_marina: 200 },
  m_hp_sofia: { th_hp_downtown: 0 },
  m_hp_priyanka: { th_hp_fin: 0 },
};

// ---- M4 Batch 3: customers, services and bookings, money --------------------------------------------------------------

/** Client addresses, extra contacts ([name, role, email, phone]) and notes ([days ago, by, body]). */
export const seedClientExtras: Record<string, { address: string; contacts?: [string, string, string?, string?][]; notes?: [number, string, string][] }> = {
  cl_hp_grant: {
    address: "Level 3, Al Wasl Clinic Tower, Downtown Dubai",
    contacts: [
      ["Hamid Yusuf", "Practice manager", "hamid@grantdental.example", "+971 4 555 0192"],
      ["Accounts", "Invoices", "accounts@grantdental.example"],
    ],
    notes: [
      [40, "Claire Dubois", "Surgery rooms must be cleaned after 18:00 only. Keys are with reception."],
      [6, "Marcus Lee", "Olivia asked about a quarterly deep clean of all three floors. Quote sent."],
    ],
  },
  cl_hp_bay: { address: "Bay Square Building 7, Business Bay", contacts: [["Lena Moss", "Building manager", "lena@baysquare.example", "+971 4 555 0177"]], notes: [[12, "Marcus Lee", "Access card for the service lift is at security desk B."]] },
  cl_hp_atlas: { address: "Atlas Hub, Sheikh Zayed Road, Floor 22", notes: [[3, "Claire Dubois", "Wants a price for weekend cleans from next month."]] },
  cl_hp_noor: { address: "Noor Apartments, Marina Promenade", contacts: [["Front desk", "Reception", "desk@noorapts.example", "+971 4 555 0233"]] },
  cl_hp_yacht: { address: "Marina Yacht Club, Pier 4" },
  cl_hp_cafe: { address: "Seaside Café, Marina Walk unit 2", notes: [[20, "Ama Osei", "Kitchen degrease every month before the health inspection."]] },
  cl_hp_villa: { address: "Villa 17, Palm Jumeirah Frond C", notes: [[2, "Ama Osei", "Lead from the website. Site survey booked."]] },
  cl_hp_gym: { address: "Pulse Gym, Al Satwa Road" },
};

/** Catalogue details for seedServices (same order): [id, category, tax rate in basis points, description]. */
export const seedServiceMeta: Record<string, [string, string, number, string][]> = {
  biz_harbor: [
    ["svc_hp_office", "Commercial", 500, "Floors, desks, kitchens and washrooms. Up to 400 m² per visit."],
    ["svc_hp_apartment", "Residential", 500, "Two-bedroom apartment, all rooms and balcony."],
    ["svc_hp_windows", "Windows", 500, "Inside and out, rope access where needed."],
    ["svc_hp_kitchen", "Commercial", 500, "Hoods, filters, surfaces and floor degrease."],
  ],
  biz_swift: [
    ["svc_sw_route", "Transport", 500, "Morning and afternoon school runs on one route, driver and vehicle included."],
    ["svc_sw_hire", "Transport", 500, "A 35-seat coach with driver for trips and events."],
  ],
  biz_lumen: [
    ["svc_lu_check", "Dental", 0, "Routine check-up."],
    ["svc_lu_hygiene", "Dental", 0, "Scale and polish with the hygienist."],
  ],
};
/** Extra services that are only quoted (not in the Batch 1 booking list). */
export const seedExtraServices: { id: string; businessId: string; name: string; category: string; minutes: number; priceMinor: number; taxRateBps: number; description: string; active: boolean }[] = [
  { id: "svc_hp_postbuild", businessId: "biz_harbor", name: "Post-construction clean", category: "Commercial", minutes: 480, priceMinor: 420000, taxRateBps: 500, description: "Dust, paint and debris removal after fit-out works.", active: true },
  { id: "svc_hp_carpet", businessId: "biz_harbor", name: "Carpet shampoo", category: "Commercial", minutes: 120, priceMinor: 30000, taxRateBps: 500, description: "Per 100 m². Discontinued: we now subcontract this.", active: false },
];
/** Forms attached to every job for a service. */
export const seedServiceForms: Record<string, string[]> = { svc_hp_office: ["fm_hp_safety", "fm_hp_signoff"], svc_hp_windows: ["fm_hp_safety"], svc_hp_kitchen: ["fm_hp_signoff"], svc_hp_postbuild: ["fm_hp_safety", "fm_hp_signoff"] };

export const seedResources: { id: string; businessId: string; name: string; kind: "vehicle" | "equipment"; locationId: string }[] = [
  { id: "rs_sw_c12", businessId: "biz_swift", name: "Coach 12", kind: "vehicle", locationId: "loc_sw_depot" },
  { id: "rs_sw_c14", businessId: "biz_swift", name: "Coach 14", kind: "vehicle", locationId: "loc_sw_depot" },
  { id: "rs_sw_m3", businessId: "biz_swift", name: "Minibus 3", kind: "vehicle", locationId: "loc_sw_depot" },
  { id: "rs_hp_van1", businessId: "biz_harbor", name: "Van 1 (Downtown)", kind: "vehicle", locationId: "loc_hp_downtown" },
  { id: "rs_hp_van2", businessId: "biz_harbor", name: "Van 2 (Marina)", kind: "vehicle", locationId: "loc_hp_marina" },
  { id: "rs_hp_rig", businessId: "biz_harbor", name: "Window rope rig", kind: "equipment", locationId: "loc_hp_downtown" },
  { id: "rs_hp_scrubber", businessId: "biz_harbor", name: "Floor scrubber", kind: "equipment", locationId: "loc_hp_marina" },
];

export type SeedFormField = { label: string; kind: "text" | "long_text" | "number" | "yes_no" | "choice" | "date" | "signature"; required: boolean; options?: string[]; help?: string };
export const seedForms: { id: string; businessId: string; name: string; description: string; attachTo: "job" | "check_in"; audience: "staff" | "customer"; fields: SeedFormField[] }[] = [
  {
    id: "fm_hp_safety",
    businessId: "biz_harbor",
    name: "Site safety check",
    description: "Filled in by the team when they check in at the site.",
    attachTo: "check_in",
    audience: "staff",
    fields: [
      { label: "Everyone is wearing gloves and safe shoes", kind: "yes_no", required: true },
      { label: "Wet-floor signs placed", kind: "yes_no", required: true },
      { label: "Working area", kind: "choice", required: true, options: ["Ground floor", "Upper floors", "Outside / facade", "Kitchen"] },
      { label: "Hazards spotted", kind: "long_text", required: false, help: "Leave empty if there were none." },
    ],
  },
  {
    id: "fm_hp_signoff",
    businessId: "biz_harbor",
    name: "Job sign-off",
    description: "The customer confirms the work in their portal.",
    attachTo: "job",
    audience: "customer",
    fields: [
      { label: "Was everything done as agreed?", kind: "yes_no", required: true },
      { label: "How would you rate the visit?", kind: "choice", required: true, options: ["5 – Excellent", "4 – Good", "3 – OK", "2 – Poor", "1 – Very poor"] },
      { label: "Anything we should know for next time?", kind: "long_text", required: false },
      { label: "Your name", kind: "signature", required: true, help: "Type your full name to sign." },
    ],
  },
];

export const seedInquiries: { id: string; businessId: string; name: string; email?: string; phone?: string; clientId?: string; locationId: string; channel: "web" | "phone" | "email" | "walk_in" | "portal"; serviceName?: string; message: string; hoursAgo: number; status: "new" | "contacted" | "won" | "lost"; assigneeId?: string }[] = [
  { id: "inq_hp_1", businessId: "biz_harbor", name: "Harbour View Hotel", email: "ops@harbourview.example", phone: "+971 4 555 0300", locationId: "loc_hp_marina", channel: "web", serviceName: "Post-construction clean", message: "We finish refurbishing 12 rooms next week and need them ready for guests by the 28th.", hoursAgo: 5, status: "new" },
  { id: "inq_hp_2", businessId: "biz_harbor", name: "Elena Novak", email: "elena.novak@example.com", clientId: "cl_hp_villa", locationId: "loc_hp_marina", channel: "phone", serviceName: "Apartment clean", message: "Weekly clean for a 5-bedroom villa, possibly with windows.", hoursAgo: 60, status: "contacted", assigneeId: "m_hp_ama" },
  { id: "inq_hp_3", businessId: "biz_harbor", name: "Dana Fox", email: "dana@atlascowork.example", clientId: "cl_hp_atlas", locationId: "loc_hp_downtown", channel: "email", serviceName: "Office deep clean", message: "Can you add Saturday cleans for the event floor?", hoursAgo: 200, status: "won", assigneeId: "m_hp_marcus" },
  { id: "inq_hp_4", businessId: "biz_harbor", name: "Jumeirah Pilates", phone: "+971 50 555 0444", locationId: "loc_hp_downtown", channel: "walk_in", message: "Asked for a daily price. Went with a cheaper provider.", hoursAgo: 400, status: "lost", assigneeId: "m_hp_marcus" },
];

/** [id, title, client, inquiry, due day offset, assignee, note, done] */
export const seedFollowUps: [string, string, string | null, string | null, number, string, string | null, boolean][] = [
  ["fu_hp_1", "Call Elena about the villa quote", "cl_hp_villa", "inq_hp_2", -1, "m_hp_ama", "She asked to compare weekly and fortnightly prices.", false],
  ["fu_hp_2", "Reply to Harbour View Hotel", null, "inq_hp_1", 0, "m_hp_ama", null, false],
  ["fu_hp_3", "Check Grant Dental has seen the quarterly quote", "cl_hp_grant", null, 2, "m_hp_marcus", null, false],
  ["fu_hp_4", "Ask Atlas about weekend access", "cl_hp_atlas", "inq_hp_3", -6, "m_hp_marcus", "Security can let us in from 07:00.", true],
  ["fu_hp_5", "Chase Seaside Café's overdue invoice", "cl_hp_cafe", null, -3, "m_hp_priyanka", null, false],
];

/** [id, client, title, kind, day offset, hour, minutes, staff, status, note] */
export const seedAppointments: [string, string, string, "consultation" | "site_survey" | "review" | "other", number, number, number, string | null, "scheduled" | "done" | "cancelled", string | null][] = [
  ["ap_hp_1", "cl_hp_villa", "Site survey for weekly cleans", "site_survey", 1, 16, 60, "m_hp_ama", "scheduled", "Measure rooms and check window access."],
  ["ap_hp_2", "cl_hp_grant", "Quarterly service review", "review", 6, 11, 45, "m_hp_marcus", "scheduled", null],
  ["ap_hp_3", "cl_hp_atlas", "Weekend clean walkthrough", "consultation", -5, 10, 30, "m_hp_marcus", "done", "Agreed Saturday 07:00 starts."],
];

export type SeedLine = [string, number, number, number, string?];
/** Quotes: lines are [description, quantity, unit price (minor), tax bps, service id]. */
export const seedQuotes: { id: string; number: string; clientId: string; title: string; issuedD: number; validD: number; status: "draft" | "sent" | "accepted" | "declined" | "expired" | "invoiced"; lines: SeedLine[]; note?: string; decidedD?: number; decisionNote?: string; requestId?: string }[] = [
  { id: "qt_hp_1", number: "Q-1001", clientId: "cl_hp_grant", title: "Quarterly deep clean, all three floors", issuedD: -6, validD: 10, status: "sent", lines: [["Office deep clean (per floor)", 3, 95000, 500, "svc_hp_office"], ["Window cleaning, inside", 1, 38000, 500, "svc_hp_windows"]], note: "Evenings after 18:00 as agreed." },
  { id: "qt_hp_2", number: "Q-1002", clientId: "cl_hp_noor", title: "Move-out cleans, three units", issuedD: 0, validD: 30, status: "draft", lines: [["Apartment clean", 3, 42000, 500, "svc_hp_apartment"]], requestId: "sr_hp_2" },
  { id: "qt_hp_3", number: "Q-1003", clientId: "cl_hp_bay", title: "Facade windows, 14 floors", issuedD: -12, validD: 18, status: "accepted", lines: [["Window cleaning, rope access (per floor)", 14, 38000, 500, "svc_hp_windows"], ["Rig set-up", 1, 60000, 500]], decidedD: -9, decisionNote: "Approved by Karan by email." },
  { id: "qt_hp_4", number: "Q-1004", clientId: "cl_hp_villa", title: "One-off villa deep clean", issuedD: -20, validD: 10, status: "declined", lines: [["Apartment clean (villa, 5 bedrooms)", 2, 42000, 500, "svc_hp_apartment"]], decidedD: -15, decisionNote: "Wants weekly visits instead." },
  { id: "qt_hp_5", number: "Q-1005", clientId: "cl_hp_gym", title: "Monthly floor scrub", issuedD: -60, validD: -30, status: "sent", lines: [["Office deep clean", 1, 95000, 500, "svc_hp_office"]] },
  { id: "qt_hp_6", number: "Q-1006", clientId: "cl_hp_yacht", title: "Clubhouse windows before the regatta", issuedD: -10, validD: 20, status: "invoiced", lines: [["Window cleaning", 2, 38000, 500, "svc_hp_windows"]], decidedD: -8 },
  { id: "qt_hp_7", number: "Q-1007", clientId: "cl_hp_atlas", title: "Saturday event-floor cleans (4 weeks)", issuedD: -4, validD: 26, status: "accepted", lines: [["Office deep clean (Saturday)", 4, 105000, 500, "svc_hp_office"]], decidedD: -2, decisionNote: "Dana accepted in the portal." },
];

export type SeedJob = {
  id: string;
  number: string;
  clientId: string;
  serviceId: string;
  status: "requested" | "scheduled" | "dispatched" | "in_progress" | "completed" | "verified";
  /** Day offset and hour; or the index (0-based) of a seedBookingPattern booking to link. */
  when?: [number, number];
  bookingIndex?: number;
  staffIds: string[];
  resourceIds: string[];
  quoteId?: string;
  requestId?: string;
  valueMinor: number;
  instructions?: string;
  /** Forms already filled: form id → answers by field index ("" leaves it empty). */
  filled?: Record<string, { by: string; customer?: boolean; answers: string[] }>;
};
export const seedJobs: SeedJob[] = [
  { id: "wo_hp_1", number: "WO-501", clientId: "cl_hp_cafe", serviceId: "svc_hp_kitchen", status: "requested", staffIds: [], resourceIds: [], valueMinor: 56000, requestId: "sr_hp_3", instructions: "Before the health inspection on the 30th." },
  { id: "wo_hp_2", number: "WO-502", clientId: "cl_hp_bay", serviceId: "svc_hp_windows", status: "scheduled", when: [4, 7], staffIds: [], resourceIds: ["rs_hp_rig"], quoteId: "qt_hp_3", valueMinor: 592000, instructions: "Rope access. Building manager Lena Moss meets you at the service lift." },
  { id: "wo_hp_3", number: "WO-503", clientId: "cl_hp_atlas", serviceId: "svc_hp_office", status: "dispatched", bookingIndex: 4, staffIds: ["m_hp_sofia"], resourceIds: ["rs_hp_van1"], valueMinor: 95000 },
  { id: "wo_hp_4", number: "WO-504", clientId: "cl_hp_grant", serviceId: "svc_hp_windows", status: "in_progress", bookingIndex: 1, staffIds: ["m_hp_tomas"], resourceIds: ["rs_hp_rig"], valueMinor: 38000, filled: { fm_hp_safety: { by: "m_hp_tomas", answers: ["Yes", "Yes", "Outside / facade", ""] } } },
  { id: "wo_hp_5", number: "WO-505", clientId: "cl_hp_bay", serviceId: "svc_hp_office", status: "completed", bookingIndex: 12, staffIds: ["m_hp_rafael"], resourceIds: ["rs_hp_van1"], valueMinor: 95000, filled: { fm_hp_safety: { by: "m_hp_rafael", answers: ["Yes", "Yes", "Upper floors", "Loose carpet tile by lift 2, reported to Lena."] } } },
  { id: "wo_hp_6", number: "WO-506", clientId: "cl_hp_yacht", serviceId: "svc_hp_windows", status: "verified", bookingIndex: 13, staffIds: ["m_hp_tomas"], resourceIds: ["rs_hp_van2"], quoteId: "qt_hp_6", valueMinor: 79800, filled: { fm_hp_safety: { by: "m_hp_tomas", answers: ["Yes", "Yes", "Outside / facade", ""] } } },
  { id: "wo_hp_7", number: "WO-507", clientId: "cl_hp_grant", serviceId: "svc_hp_windows", status: "completed", bookingIndex: 16, staffIds: ["m_hp_tomas"], resourceIds: [], valueMinor: 38000, filled: { fm_hp_safety: { by: "m_hp_tomas", answers: ["Yes", "No", "Ground floor", "No signs in the van; borrowed from reception."] } } },
  { id: "wo_hp_8", number: "WO-508", clientId: "cl_hp_grant", serviceId: "svc_hp_office", status: "verified", bookingIndex: 21, staffIds: ["m_hp_rafael"], resourceIds: ["rs_hp_van1"], valueMinor: 95000, filled: { fm_hp_safety: { by: "m_hp_rafael", answers: ["Yes", "Yes", "Upper floors", ""] }, fm_hp_signoff: { by: "Olivia Grant", customer: true, answers: ["Yes", "5 – Excellent", "Thank you, the surgery looked spotless.", "Olivia Grant"] } } },
];
/** The job codes on the job sheets' QR codes (for the job site check-in). */
export const seedJobCodes: Record<string, string> = { wo_hp_2: "JOB-502-K7", wo_hp_3: "JOB-503-P2", wo_hp_4: "JOB-504-M9", wo_hp_5: "JOB-505-T4", wo_hp_6: "JOB-506-W1", wo_hp_7: "JOB-507-H8", wo_hp_8: "JOB-508-B3" };

export const seedServiceRequests: { id: string; number: string; clientId: string; serviceId: string; preferredD?: number; preferredTime: "morning" | "afternoon" | "any"; details: string; source: "portal" | "staff" | "inquiry"; status: "new" | "quoted" | "scheduled" | "declined"; hoursAgo: number; by: string; quoteId?: string; jobId?: string; declineReason?: string }[] = [
  { id: "sr_hp_1", number: "SR-301", clientId: "cl_hp_grant", serviceId: "svc_hp_kitchen", preferredD: 9, preferredTime: "afternoon", details: "Staff kitchen on floor 2 needs a degrease before our audit.", source: "portal", status: "new", hoursAgo: 20, by: "Olivia Grant" },
  { id: "sr_hp_2", number: "SR-302", clientId: "cl_hp_noor", serviceId: "svc_hp_apartment", preferredD: 12, preferredTime: "morning", details: "Three units being handed back: 4B, 7A and 9C.", source: "staff", status: "quoted", hoursAgo: 30, by: "Ama Osei", quoteId: "qt_hp_2" },
  { id: "sr_hp_3", number: "SR-303", clientId: "cl_hp_cafe", serviceId: "svc_hp_kitchen", preferredTime: "any", details: "Monthly degrease, inspection on the 30th.", source: "staff", status: "scheduled", hoursAgo: 50, by: "Ama Osei", jobId: "wo_hp_1" },
  { id: "sr_hp_4", number: "SR-304", clientId: "cl_hp_gym", serviceId: "svc_hp_office", preferredTime: "any", details: "One-off clean of the changing rooms.", source: "staff", status: "declined", hoursAgo: 300, by: "Marcus Lee", declineReason: "Client account is inactive until the overdue invoice is settled." },
];

export const seedContracts: { id: string; number: string; clientId: string; serviceId: string; every: "week" | "month"; weekdays?: number[]; dayOfMonth?: number; startTime: string; startD: number; endD?: number; staffId?: string; priceMinor: number; status: "active" | "paused" | "ended"; visitsDone: number }[] = [
  { id: "ct_hp_1", number: "CT-01", clientId: "cl_hp_grant", serviceId: "svc_hp_office", every: "week", weekdays: [2, 4], startTime: "18:30", startD: -120, staffId: "m_hp_rafael", priceMinor: 90000, status: "active", visitsDone: 34 },
  { id: "ct_hp_2", number: "CT-02", clientId: "cl_hp_cafe", serviceId: "svc_hp_kitchen", every: "month", dayOfMonth: 25, startTime: "06:00", startD: -200, staffId: "m_hp_lina", priceMinor: 52000, status: "paused", visitsDone: 6 },
];

/** Invoice payments: invoice number → [amount, day offset, method, reference]. */
export const seedInvoicePayments: Record<string, [number, number, "bank_transfer" | "card" | "cash" | "cheque", string?][]> = { "HP-2404": [[60000, -3, "bank_transfer", "MYC-TT-88213"]] };

export const seedExpenses: { id: string; businessId: string; d: number; category: "supplies" | "fuel" | "equipment" | "subcontractor" | "travel" | "other"; vendor: string; description: string; amountMinor: number; taxMinor: number; locationId: string; byId: string; status: "submitted" | "approved" | "rejected"; receipt?: string; jobId?: string; note?: string }[] = [
  { id: "ex_hp_1", businessId: "biz_harbor", d: -9, category: "supplies", vendor: "CleanPro Supplies", description: "Microfibre cloths, degreaser, bin liners", amountMinor: 64250, taxMinor: 3060, locationId: "loc_hp_downtown", byId: "m_hp_marcus", status: "approved", receipt: "cleanpro-invoice-5531.pdf" },
  { id: "ex_hp_2", businessId: "biz_harbor", d: -4, category: "fuel", vendor: "ENOC Marina", description: "Van 2 fuel", amountMinor: 21000, taxMinor: 1000, locationId: "loc_hp_marina", byId: "m_hp_ama", status: "submitted", receipt: "enoc-receipt.jpg" },
  { id: "ex_hp_3", businessId: "biz_harbor", d: -15, category: "equipment", vendor: "Kärcher Middle East", description: "Replacement scrubber pads", amountMinor: 89250, taxMinor: 4250, locationId: "loc_hp_marina", byId: "m_hp_ama", status: "approved", receipt: "karcher-0912.pdf" },
  { id: "ex_hp_4", businessId: "biz_harbor", d: -2, category: "subcontractor", vendor: "Gulf Carpet Care", description: "Carpet shampoo, Bay Square floor 9", amountMinor: 157500, taxMinor: 7500, locationId: "loc_hp_downtown", byId: "m_hp_marcus", status: "submitted", jobId: "wo_hp_5" },
  { id: "ex_hp_5", businessId: "biz_harbor", d: -11, category: "travel", vendor: "Careem", description: "Taxi to Palm Villa site survey", amountMinor: 8500, taxMinor: 0, locationId: "loc_hp_marina", byId: "m_hp_ama", status: "rejected", note: "Use Van 2 for site visits." },
];

/** Hourly pay in minor units, and the overtime multiplier per business. */
export const seedPayRates: Record<string, number> = { m_hp_marcus: 9500, m_hp_ama: 9000, m_hp_sofia: 4500, m_hp_rafael: 5200, m_hp_lina: 4500, m_hp_ahmed: 6000, m_hp_tomas: 7500, m_lu_alice: 1850 };
export const seedPayRules: Record<string, { overtimeMultiplier: number }> = { biz_harbor: { overtimeMultiplier: 1.5 }, biz_lumen: { overtimeMultiplier: 1.5 }, biz_swift: { overtimeMultiplier: 1.25 } };

// ---- M4 Batch 4: inventory, compliance, reports, AI, recognition, directory -----------------------------------------

export const seedSuppliers: { id: string; businessId: string; name: string; contact?: string; email?: string; phone?: string; categories: string[]; leadDays: number; active: boolean }[] = [
  { id: "sup_hp_gulfclean", businessId: "biz_harbor", name: "Gulf Clean Supplies", contact: "Rashid Omar", email: "orders@gulfclean.example", phone: "+971 4 555 0301", categories: ["Chemicals", "Consumables"], leadDays: 2, active: true },
  { id: "sup_hp_protools", businessId: "biz_harbor", name: "ProTools Equipment", contact: "Hannah Weiss", email: "sales@protools.example", phone: "+971 4 555 0302", categories: ["Equipment"], leadDays: 7, active: true },
  { id: "sup_hp_safewear", businessId: "biz_harbor", name: "SafeWear Uniforms", contact: "Joel Mensah", email: "hello@safewear.example", categories: ["Safety", "Uniforms"], leadDays: 5, active: true },
  { id: "sup_lu_dentaply", businessId: "biz_lumen", name: "DentaSupply UK", email: "orders@dentasupply.example", categories: ["Clinical"], leadDays: 3, active: true },
];

/** [id, businessId, location, sku, name, category, unit, onHand, reorderLevel, reorderQty, unitCostMinor, supplier, last counted (days ago)] */
export const seedInventory: [string, string, string, string, string, string, string, number, number, number, number, string, number][] = [
  ["inv_hp_glass_dt", "biz_harbor", "loc_hp_downtown", "CH-GLS-5", "Glass cleaner 5 L", "Chemicals", "can", 3, 6, 12, 3800, "sup_hp_gulfclean", 6],
  ["inv_hp_floor_dt", "biz_harbor", "loc_hp_downtown", "CH-FLR-5", "Floor detergent 5 L", "Chemicals", "can", 14, 6, 12, 4200, "sup_hp_gulfclean", 6],
  ["inv_hp_micro_dt", "biz_harbor", "loc_hp_downtown", "CN-MCF-50", "Microfibre cloths (pack of 50)", "Consumables", "pack", 9, 4, 6, 6500, "sup_hp_gulfclean", 6],
  ["inv_hp_bags_dt", "biz_harbor", "loc_hp_downtown", "CN-BAG-200", "Bin liners (roll of 200)", "Consumables", "roll", 22, 10, 20, 2400, "sup_hp_gulfclean", 6],
  ["inv_hp_gloves_ma", "biz_harbor", "loc_hp_marina", "SF-GLV-100", "Nitrile gloves (box of 100)", "Safety", "box", 2, 5, 10, 3200, "sup_hp_safewear", 9],
  ["inv_hp_degrease_ma", "biz_harbor", "loc_hp_marina", "CH-DGR-5", "Kitchen degreaser 5 L", "Chemicals", "can", 8, 4, 8, 5600, "sup_hp_gulfclean", 9],
  ["inv_hp_pads_ma", "biz_harbor", "loc_hp_marina", "EQ-PAD-17", "Scrubber pads 17\"", "Equipment", "piece", 6, 3, 6, 9500, "sup_hp_protools", 9],
  ["inv_hp_poles_ma", "biz_harbor", "loc_hp_marina", "EQ-POL-6", "Telescopic water-fed pole 6 m", "Equipment", "piece", 2, 1, 1, 145000, "sup_hp_protools", 30],
  ["inv_lu_gloves", "biz_lumen", "loc_lu_clerkenwell", "CL-GLV", "Examination gloves (box)", "Clinical", "box", 4, 10, 20, 650, "sup_lu_dentaply", 2],
];

/** [item, days ago, kind, quantity (signed), by member, note] */
export const seedStockMoves: [string, number, "received" | "used" | "adjusted" | "count", number, string, string?][] = [
  ["inv_hp_glass_dt", 20, "received", 12, "m_hp_marcus", "PR-099"],
  ["inv_hp_glass_dt", 12, "used", -5, "m_hp_sofia"],
  ["inv_hp_glass_dt", 6, "count", -1, "m_hp_marcus", "Monthly count"],
  ["inv_hp_glass_dt", 2, "used", -3, "m_hp_rafael"],
  ["inv_hp_micro_dt", 4, "used", -3, "m_hp_sofia"],
  ["inv_hp_gloves_ma", 9, "count", 0, "m_hp_ama", "Monthly count"],
  ["inv_hp_gloves_ma", 3, "used", -4, "m_hp_lina"],
  ["inv_hp_degrease_ma", 1, "used", -2, "m_hp_lina", "Seaside Café kitchen"],
];

/** Purchase requests: [id, number, business, supplier, location, lines [item, qty], status, requested by, days ago, note] */
export const seedPurchases: [string, string, string, string, string, [string, number][], "pending" | "approved" | "ordered" | "received" | "rejected", string, number, string?][] = [
  ["pr_hp_099", "PR-099", "biz_harbor", "sup_hp_gulfclean", "loc_hp_downtown", [["inv_hp_glass_dt", 12], ["inv_hp_floor_dt", 12]], "received", "m_hp_marcus", 23],
  ["pr_hp_100", "PR-100", "biz_harbor", "sup_hp_protools", "loc_hp_marina", [["inv_hp_pads_ma", 6]], "ordered", "m_hp_ama", 4, "Pads for the new scrubber."],
  ["pr_hp_101", "PR-101", "biz_harbor", "sup_hp_gulfclean", "loc_hp_downtown", [["inv_hp_glass_dt", 12], ["inv_hp_micro_dt", 6]], "pending", "m_hp_marcus", 0, "Trolley 2 is low on glass cleaner (Sofia)."],
  ["pr_hp_098", "PR-098", "biz_harbor", "sup_hp_safewear", "loc_hp_marina", [["inv_hp_gloves_ma", 40]], "rejected", "m_hp_ama", 15, "Too many for one month."],
];

/** Business documents: [id, business, title, kind, access, location, issuer, reference, expires (days from today), reminder days, versions [file, days ago, by, note]] */
export const seedBizDocuments: [string, string, string, "contract" | "policy" | "licence" | "insurance" | "other", "everyone" | "managers" | "finance" | "owners", string | null, string | null, string | null, number | null, number, [string, number, string, string?][]][] = [
  ["doc_hp_tradelicence", "biz_harbor", "Trade licence", "licence", "managers", null, "Dubai Economy and Tourism", "TL-778120", 10, 30, [["Trade licence 2026.pdf", 355, "m_hp_hassan"]]],
  ["doc_hp_permit", "biz_harbor", "Municipality cleaning permit", "licence", "managers", "loc_hp_marina", "Dubai Municipality", "DM-CL-5521", 140, 30, [["Cleaning permit Marina.pdf", 220, "m_hp_claire"]]],
  ["doc_hp_liability", "biz_harbor", "Public liability insurance", "insurance", "finance", null, "Oasis Insurance", "PL-2026-0912", 75, 45, [["Liability policy schedule.pdf", 290, "m_hp_priyanka"]]],
  ["doc_hp_grant", "biz_harbor", "Grant Dental service contract", "contract", "managers", "loc_hp_downtown", "Grant Dental Group", "SC-2026-04", 190, 30, [["Grant Dental contract v1.pdf", 180, "m_hp_claire"], ["Grant Dental contract v2.pdf", 40, "m_hp_claire", "Added Saturday visits"]]],
  ["doc_hp_staffcontract", "biz_harbor", "Employment contract template", "contract", "owners", null, null, null, null, 0, [["Employment contract template.docx", 400, "m_hp_hassan"]]],
  ["doc_hp_hs", "biz_harbor", "Health and safety policy", "policy", "everyone", null, null, "POL-01", null, 0, [["Health and safety policy v1.pdf", 380, "m_hp_claire"], ["Health and safety policy v2.pdf", 60, "m_hp_claire", "Chemical handling section rewritten"]]],
  ["doc_hp_conduct", "biz_harbor", "Code of conduct", "policy", "everyone", null, null, "POL-02", null, 0, [["Code of conduct.pdf", 300, "m_hp_hassan"]]],
  ["doc_lu_cqc", "biz_lumen", "CQC registration", "licence", "managers", null, "Care Quality Commission", "1-1199", 300, 60, [["CQC certificate.pdf", 4, "m_lu_jonas"]]],
];

/** Staff certifications: [id, member, name, issuer, number, issued (days ago), expires (days from today, null = never)] */
export const seedCertifications: [string, string, string, string, string | null, number, number | null][] = [
  ["cert_hp_rafael_height", "m_hp_rafael", "Working at height", "Safety Academy UAE", "WAH-22817", 377, -12],
  ["cert_hp_tomas_irata", "m_hp_tomas", "IRATA rope access level 2", "IRATA International", "2/188204", 400, 330],
  ["cert_hp_sofia_firstaid", "m_hp_sofia", "First aid at work", "Red Crescent", "FA-55120", 710, 20],
  ["cert_hp_ahmed_coshh", "m_hp_ahmed", "COSHH awareness", "Safety Academy UAE", null, 200, 530],
  ["cert_hp_marcus_firstaid", "m_hp_marcus", "First aid at work", "Red Crescent", "FA-51007", 300, 430],
  ["cert_hp_lina_food", "m_hp_lina", "Food hygiene level 2", "Dubai Municipality", null, 90, null],
];

/** The month of report data: deterministic, generated from these rules (no randomness between reloads). */
export const REPORT_DAYS = 35;
export const seedReportStaff = ["m_hp_marcus", "m_hp_ama", "m_hp_sofia", "m_hp_rafael", "m_hp_lina", "m_hp_ahmed", "m_hp_tomas"];
/** Per day of the month: jobs per service at each location; [service index, location, staff member, minutes]. */
export function seedReportMonth(): {
  attendance: { memberId: string; day: number; scheduled: number; worked: number; lateMinutes: number; missed: boolean }[];
  tasks: { day: number; doneDay: number | null; dueDay: number; assigneeId: string; locationId: string }[];
  jobs: { day: number; service: number; locationId: string; memberId: string; minutes: number; revenueMinor: number }[];
  expenses: { day: number; service: number; locationId: string; amountMinor: number }[];
} {
  let seed = 20261220;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const loc = (m: string) => (["m_hp_ama", "m_hp_lina", "m_hp_ahmed"].includes(m) ? "loc_hp_marina" : "loc_hp_downtown");
  const attendance = [];
  const tasks = [];
  const jobs = [];
  const expenses = [];
  const prices = [95000, 42000, 38000, 56000];
  const minutes = [180, 120, 90, 120];
  for (let day = -REPORT_DAYS; day < 0; day++) {
    const dow = (((new Date().getUTCDay() + day) % 7) + 7) % 7;
    if (dow === 0) continue; // Sundays closed
    for (const m of seedReportStaff) {
      if (m === "m_hp_ahmed" && day > -14) continue; // on leave for the last two weeks
      const scheduled = m === "m_hp_tomas" ? (dow === 2 || dow === 4 ? 360 : 0) : dow === 6 ? 240 : 480;
      if (!scheduled) continue;
      const missed = rnd() < 0.03;
      const late = !missed && rnd() < (m === "m_hp_rafael" ? 0.25 : 0.08) ? 10 + Math.round(rnd() * 25) : 0;
      const extra = m === "m_hp_marcus" ? 60 + Math.round(rnd() * 60) : Math.round((rnd() - 0.4) * 50);
      attendance.push({ memberId: m, day, scheduled, worked: missed ? 0 : Math.max(0, scheduled + extra - late), lateMinutes: late, missed });
    }
    const n = 1 + Math.floor(rnd() * 4);
    for (let i = 0; i < n; i++) {
      const who = seedReportStaff[Math.floor(rnd() * seedReportStaff.length)]!;
      const due = day + 1 + Math.floor(rnd() * 4);
      const r = rnd();
      const doneDay = r < 0.75 ? Math.min(-1, day + Math.floor(rnd() * 5)) : r < 0.88 ? Math.min(-1, due + 2) : null;
      tasks.push({ day, doneDay, dueDay: due, assigneeId: who, locationId: loc(who) });
    }
    const j = 2 + Math.floor(rnd() * 3);
    for (let i = 0; i < j; i++) {
      const service = Math.floor(rnd() * 4);
      const who = service === 2 && rnd() < 0.6 ? "m_hp_tomas" : seedReportStaff[Math.floor(rnd() * 6)]!;
      jobs.push({ day, service, locationId: loc(who), memberId: who, minutes: minutes[service]! + Math.round((rnd() - 0.3) * 40), revenueMinor: prices[service]! });
    }
    if (dow === 1) for (let s = 0; s < 4; s++) expenses.push({ day, service: s, locationId: s === 3 ? "loc_hp_marina" : "loc_hp_downtown", amountMinor: [18000, 9000, 6500, 21000][s]! + Math.round(rnd() * 5000) });
  }
  return { attendance, tasks, jobs, expenses };
}

export const RECOGNITION_VALUES = ["Above and beyond", "Team player", "Customer first", "Safety champion", "Attention to detail"];
export const RECOGNITION_ALLOWANCE = 100;
/** [id, from, to[], value, message, points, days ago] */
export const seedRecognitions: [string, string, string[], string, string, number, number][] = [
  ["rec_1", "m_hp_marcus", ["m_hp_sofia"], "Customer first", "Bay Square's facilities manager called to say the lobby has never looked better. Great work, Sofia.", 30, 1],
  ["rec_2", "m_hp_tomas", ["m_hp_rafael"], "Team player", "Thanks for jumping in on the atrium job at short notice.", 20, 3],
  ["rec_3", "m_hp_claire", ["m_hp_lina", "m_hp_ama"], "Above and beyond", "Covering the Seaside Café late shift so the kitchen was ready for breakfast.", 25, 5],
  ["rec_4", "m_hp_ama", ["m_hp_ahmed"], "Safety champion", "Spotted the frayed cable on the scrubber before anyone got hurt.", 40, 12],
  ["rec_5", "m_hp_sofia", ["m_hp_marcus"], "Team player", "For sorting the trolley restock the same afternoon.", 10, 16],
  ["rec_6", "m_hp_hassan", ["m_hp_tomas"], "Attention to detail", "The Grant Dental windows were spotless, the client noticed.", 50, 24],
];
export const seedRewards: { id: string; businessId: string; name: string; points: number }[] = [
  { id: "rw_hp_coffee", businessId: "biz_harbor", name: "Coffee voucher", points: 30 },
  { id: "rw_hp_lunch", businessId: "biz_harbor", name: "Team lunch on us", points: 80 },
  { id: "rw_hp_dayoff", businessId: "biz_harbor", name: "Extra half day off", points: 150 },
  { id: "rw_hp_gift", businessId: "biz_harbor", name: "AED 200 gift card", points: 200 },
];
/** [id, member, reward, status, days ago] */
export const seedRedemptions: [string, string, string, "requested" | "approved" | "declined", number][] = [
  ["red_1", "m_hp_tomas", "rw_hp_coffee", "approved", 20],
  ["red_2", "m_hp_ahmed", "rw_hp_coffee", "requested", 2],
];

/** [id, member, text, due (days from today), created by, done] */
export const seedReminders: [string, string, string, number, string, boolean][] = [
  ["rem_hp_1", "m_hp_marcus", "Book Rafael's working at height refresher", 2, "Claire Dubois", false],
  ["rem_hp_2", "m_hp_hassan", "Renew the trade licence", 5, "Claire Dubois", false],
  ["rem_hp_3", "m_hp_sofia", "Bring the trolley 2 checklist to the morning briefing", -1, "Marcus Lee", true],
];

/** Directory listings for businesses on CollabMint (Batch 5's marketplace reuses these). */
export const seedListings: Record<string, { listed: boolean; summary: string; areas: string[]; email?: string; phone?: string; website?: string }> = {
  biz_harbor: { listed: true, summary: "Commercial and residential cleaning across Downtown and Dubai Marina, with rope-access window teams.", areas: ["Downtown Dubai", "Dubai Marina", "Business Bay", "JLT"], email: "hello@harborpine.example", phone: "+971 4 555 0100", website: "https://harborpine.example" },
  biz_lumen: { listed: false, summary: "Friendly dental practice in Clerkenwell.", areas: ["Clerkenwell", "Islington"], email: "hello@lumendental.example" },
  biz_swift: { listed: true, summary: "School runs, staff shuttles and event coaches with trained, vetted drivers.", areas: ["Al Quoz", "Al Barsha", "Jumeirah", "Downtown Dubai"], email: "bookings@swiftcoaches.example", phone: "+971 4 555 0700" },
};
/** Other businesses in the directory (no demo login). */
export const seedDirectoryOnly: { slug: string; name: string; industry: string; summary: string; services: string[]; areas: string[]; city: string; locations: { name: string; city: string }[]; email?: string; phone?: string; website?: string }[] = [
  { slug: "sparkle-squad", name: "Sparkle Squad", industry: "Cleaning services", summary: "Same-day apartment and move-out cleans.", services: ["Apartment clean", "Move-out clean", "Carpet shampoo"], areas: ["JVC", "Al Barsha", "Dubai Marina"], city: "Dubai", locations: [{ name: "Al Barsha", city: "Dubai" }], email: "book@sparklesquad.example" },
  { slug: "coolair-hvac", name: "CoolAir HVAC", industry: "Maintenance", summary: "AC servicing, duct cleaning and emergency repairs, 24/7.", services: ["AC service", "Duct cleaning", "Emergency repair"], areas: ["Downtown Dubai", "Business Bay", "Jumeirah"], city: "Dubai", locations: [{ name: "Al Quoz", city: "Dubai" }], phone: "+971 4 555 0400" },
  { slug: "green-thumb", name: "Green Thumb Gardens", industry: "Landscaping", summary: "Villa gardens, irrigation and seasonal planting.", services: ["Garden maintenance", "Irrigation", "Planting"], areas: ["Arabian Ranches", "Jumeirah", "Emirates Hills"], city: "Dubai", locations: [{ name: "Al Quoz", city: "Dubai" }], website: "https://greenthumb.example" },
  { slug: "pawfect-care", name: "Pawfect Pet Care", industry: "Pet services", summary: "Dog walking, pet sitting and grooming visits.", services: ["Dog walking", "Pet sitting", "Grooming"], areas: ["Dubai Marina", "JLT", "The Greens"], city: "Dubai", locations: [{ name: "JLT", city: "Dubai" }], email: "woof@pawfect.example" },
  { slug: "brightsmile-clinic", name: "BrightSmile Clinic", industry: "Health clinic", summary: "Family dentistry and hygiene appointments.", services: ["Check-up", "Hygienist clean", "Whitening"], areas: ["Islington", "Clerkenwell", "Angel"], city: "London", locations: [{ name: "Angel", city: "London" }], phone: "+44 20 5550 0123" },
  { slug: "saffron-table", name: "Saffron Table Catering", industry: "Catering", summary: "Buffets, BBQs and family-style catering for community events of 30 to 400 guests.", services: ["Event buffet", "BBQ catering", "Kids' party menu", "Dessert table"], areas: ["Al Barsha", "Jumeirah", "Arabian Ranches", "Al Quoz"], city: "Dubai", locations: [{ name: "Al Barsha kitchen", city: "Dubai" }], email: "events@saffrontable.example", phone: "+971 4 555 0800" },
  { slug: "bright-path-tutoring", name: "Bright Path Tutoring", industry: "Education", summary: "Qualified tutors for maths, English and science, at home or online, ages 6 to 16.", services: ["Maths tutoring", "English tutoring", "Science tutoring", "Exam preparation"], areas: ["Jumeirah", "Al Barsha", "Dubai Marina", "Online"], city: "Dubai", locations: [{ name: "Online and home visits", city: "Dubai" }], email: "hello@brightpath.example", website: "https://brightpath.example" },
  { slug: "fixit-handyman", name: "FixIt Handyman", industry: "Maintenance", summary: "Small repairs, furniture assembly and painting.", services: ["Handyman", "Furniture assembly", "Painting"], areas: ["Business Bay", "Downtown Dubai", "Al Barsha"], city: "Dubai", locations: [{ name: "Business Bay", city: "Dubai" }], email: "jobs@fixit.example" },
];
