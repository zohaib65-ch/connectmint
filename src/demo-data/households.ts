// M3 standalone HomeConnect seed (docs/api-contract.md § Standalone HomeConnect). Day offsets (`d`) are relative
// to "today" when the mock store is built. Read only by src/lib/api (ESLint blocks it elsewhere).
//
// - hhs_asante: standalone household, no camp, Family plan (full HomeConnect), two properties, every family role.
// - hh_214: the camp Lite household (House 214, Haddad). Its staff, tasks and groceries live in the HomeConnect Lite
//   store; the upgrade keeps those records and only adds a household subscription on the same id.
// - hhs_varga: a second standalone household (Home plan, one property) for privacy checks.
//
// Batch 2: a standalone household's staff, tasks, checklists, groceries, meals, attendance and leave use the same
// records and rules as HomeConnect Lite. The builder in src/lib/api/mock/seeds/home-connect.ts adds the `standalone*`
// arrays below to the Lite store. Staff here have no CollabMint account: tasks and leave refer to them by staff id.

import type { SeedPerson } from "./people";
import { hcTemplates, type SeedHcAttendance, type SeedHcChecklist, type SeedHcGrocery, type SeedHcLeave, type SeedHcList, type SeedHcMeal, type SeedHcTask, type SeedHcTemplate } from "./home-connect";
import type { GroceryCategory, GroceryUnit, InventoryLocation, Weekday } from "@/lib/api/domains/home-connect/types";

import type { FamilyRole, HouseholdFeature, HouseholdPermission, HouseholdPlanKey } from "@/lib/api/domains/households/types";

export const HOUSEHOLD_CURRENCY = "USD";

export const householdPlanCatalog: {
  key: Exclude<HouseholdPlanKey, "lite">;
  name: string;
  monthlyMinor: number;
  annualMinor: number;
  properties: number | null;
  staff: number | null;
  trialDays: number;
  summary: string;
  features: HouseholdFeature[];
}[] = [
  { key: "home", name: "Home", monthlyMinor: 1900, annualMinor: 19000, properties: 1, staff: 5, trialDays: 14, summary: "One home, up to 5 staff, family roles.", features: ["hc.core", "hc.roles"] },
  {
    key: "family",
    name: "Family",
    monthlyMinor: 3900,
    annualMinor: 39000,
    properties: 3,
    staff: 15,
    trialDays: 14,
    summary: "Up to 3 properties and 15 staff, staff documents, payroll, AI meal planning and the Household Assistant.",
    features: ["hc.core", "hc.roles", "hc.staff_documents", "hc.payroll", "hc.multi_property", "hc.ai"],
  },
  {
    key: "estate",
    name: "Estate",
    monthlyMinor: 7900,
    annualMinor: 79000,
    properties: null,
    staff: null,
    trialDays: 14,
    summary: "Unlimited properties and staff for larger estates.",
    features: ["hc.core", "hc.roles", "hc.staff_documents", "hc.payroll", "hc.multi_property", "hc.ai"],
  },
];

/** What each role may do by default. Owner always has everything and can't be edited. */
export const defaultRolePermissions: Record<FamilyRole, HouseholdPermission[]> = {
  owner: ["members.manage", "staff.manage", "staff.message", "tasks.manage", "groceries.approve", "payroll.view", "budgets.view", "properties.manage", "maintenance.view", "assistant.use", "billing.manage"],
  manager: ["staff.manage", "staff.message", "tasks.manage", "groceries.approve", "budgets.view", "properties.manage", "maintenance.view", "assistant.use"],
  // Batch 4: adults keep the Household Assistant and maintenance they had in Batch 3 (decision D-M3-B4-01).
  adult: ["staff.message", "tasks.manage", "groceries.approve", "maintenance.view", "assistant.use"],
  teen: ["tasks.manage"],
  viewer: [],
};

export const householdPeople: SeedPerson[] = [
  { id: "u_adjoa", name: "Adjoa Asante", email: "adjoa.asante@home.example", phone: "+1 415 555 0141", memberships: [], directoryVisible: false },
  { id: "u_kofi", name: "Kofi Asante", email: "kofi.asante@home.example", memberships: [], directoryVisible: false },
  { id: "u_efua", name: "Efua Asante", email: "efua.asante@home.example", memberships: [], directoryVisible: false },
  { id: "u_yaw", name: "Yaw Asante", email: "yaw.asante@home.example", memberships: [], directoryVisible: false },
  { id: "u_abena", name: "Abena Owusu", email: "abena.owusu@home.example", memberships: [], directoryVisible: false },
  { id: "u_petra", name: "Petra Varga", email: "petra.varga@home.example", memberships: [], directoryVisible: false },
  // Batch 4: staff logins for the Staff workspace (/homeconnect/work). Zsófia works for two households.
  { id: "u_lucia", name: "Lucía Morales", email: "lucia.m@staff.example", memberships: [], directoryVisible: false },
  { id: "u_zsofia", name: "Zsófia Kiss", email: "zsofia.kiss@staff.example", memberships: [], directoryVisible: false },
];

export type SeedHousehold = {
  id: string;
  /** URL slug: /homeconnect/[slug]. */
  slug: string;
  name: string;
  timeZone: string;
  currency: string;
  /** Set for the Lite household that lives inside a camp. */
  campId?: string;
  plan: HouseholdPlanKey;
  status: "trialing" | "active" | "past_due" | "cancelled" | "none";
  interval?: "monthly" | "annual";
  renewsD?: number;
  trialEndsD?: number;
  card?: { brand: string; last4: string; expMonth: number; expYear: number };
  invoices?: number;
  createdD: number;
};

export const seedHouseholds: SeedHousehold[] = [
  { id: "hhs_asante", slug: "asante-family", name: "Asante household", timeZone: "America/Los_Angeles", currency: HOUSEHOLD_CURRENCY, plan: "family", status: "active", interval: "monthly", renewsD: 12, card: { brand: "Visa", last4: "4242", expMonth: 9, expYear: 2028 }, invoices: 7, createdD: -210 },
  // Batch 4: Ama Osei is a Birch Hollow resident whose own household is connected to her camp account (CampConnect).
  { id: "hhs_osei", slug: "osei-family", name: "Osei household", timeZone: "Europe/London", currency: HOUSEHOLD_CURRENCY, plan: "home", status: "active", interval: "monthly", renewsD: 20, card: { brand: "Mastercard", last4: "5100", expMonth: 4, expYear: 2029 }, invoices: 3, createdD: -95 },
  { id: "hhs_varga", slug: "varga-family", name: "Varga household", timeZone: "Europe/Budapest", currency: HOUSEHOLD_CURRENCY, plan: "home", status: "trialing", interval: "annual", trialEndsD: 9, createdD: -5 },
  // Lite (camp): no household subscription yet; HomeConnect Lite comes with the camp's Plus plan.
  { id: "hh_214", slug: "haddad-family", name: "Haddad household", timeZone: "Asia/Dubai", currency: HOUSEHOLD_CURRENCY, campId: "camp_alder", plan: "lite", status: "none", createdD: -400 },
];

export const seedFamilyMembers: { householdId: string; personId: string; role: FamilyRole; relation?: string }[] = [
  { householdId: "hhs_asante", personId: "u_adjoa", role: "owner", relation: "Parent" },
  { householdId: "hhs_asante", personId: "u_kofi", role: "manager", relation: "Parent" },
  { householdId: "hhs_asante", personId: "u_efua", role: "adult", relation: "Adult child" },
  { householdId: "hhs_asante", personId: "u_yaw", role: "teen", relation: "Child, 16" },
  { householdId: "hhs_asante", personId: "u_abena", role: "viewer", relation: "Grandparent" },
  { householdId: "hhs_varga", personId: "u_petra", role: "owner" },
  { householdId: "hhs_osei", personId: "u_ama", role: "owner", relation: "Parent" },
  // Lite household: Noor is the HomeConnect manager in the camp, Karim a contributor. They map to owner and adult.
  { householdId: "hh_214", personId: "u_noor", role: "owner", relation: "Parent" },
  { householdId: "hh_214", personId: "u_karim", role: "adult", relation: "Parent" },
];

/** Per-household overrides of the default role permissions (owner is never stored). */
export const seedRolePermissions: { householdId: string; role: Exclude<FamilyRole, "owner">; permissions: HouseholdPermission[] }[] = [
  { householdId: "hhs_asante", role: "manager", permissions: ["staff.manage", "staff.message", "tasks.manage", "groceries.approve", "budgets.view", "payroll.view", "properties.manage", "maintenance.view", "assistant.use"] },
];

export const seedProperties: { id: string; householdId: string; name: string; kind: "primary" | "holiday" | "rental" | "other"; city: string; primary?: boolean }[] = [
  { id: "prop_asante_main", householdId: "hhs_asante", name: "Main house", kind: "primary", city: "Palo Alto, CA", primary: true },
  { id: "prop_asante_lake", householdId: "hhs_asante", name: "Lake house", kind: "holiday", city: "Lake Tahoe, CA" },
  { id: "prop_osei_home", householdId: "hhs_osei", name: "Birch Hollow house", kind: "primary", city: "Birch Hollow", primary: true },
  { id: "prop_varga_flat", householdId: "hhs_varga", name: "Budapest flat", kind: "primary", city: "Budapest", primary: true },
  { id: "prop_214", householdId: "hh_214", name: "House 214", kind: "primary", city: "Stephanie camp", primary: true },
];

export type SeedHouseholdStaff = {
  id: string;
  householdId: string;
  name: string;
  jobRole: "housekeeper" | "cook" | "driver" | "gardener" | "nanny" | "caregiver" | "other";
  jobTitle?: string;
  employmentType: "full_time" | "part_time" | "live_in" | "occasional";
  status: "invited" | "active" | "on_leave" | "ended";
  startD: number;
  endD?: number;
  endReason?: string;
  leaveUntilD?: number;
  payMonthlyMinor?: number;
  /** A staff login account (mock): "active" means they have signed in to the staff workspace. */
  login?: "active";
  /** Batch 4: the CollabMint account that signs in to the Staff workspace as this staff member. */
  account?: string;
  email?: string;
  phone?: string;
  propertyIds: string[];
  schedule: { weekday: "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun"; start: string; end: string }[];
  documents: { id: string; name: string; kind: "contract" | "id" | "certificate" | "other"; d: number; expiresD?: number }[];
};

const weekdays = (start: string, end: string) => (["mon", "tue", "wed", "thu", "fri"] as const).map((weekday) => ({ weekday, start, end }));

export const seedHouseholdStaff: SeedHouseholdStaff[] = [
  {
    id: "hstf_lucia",
    householdId: "hhs_asante",
    name: "Lucía Morales",
    jobRole: "housekeeper",
    employmentType: "full_time",
    status: "active",
    startD: -380,
    payMonthlyMinor: 420000,
    login: "active",
    account: "u_lucia",
    email: "lucia.m@staff.example",
    propertyIds: ["prop_asante_main"],
    schedule: weekdays("08:00", "16:00"),
    documents: [
      { id: "doc_lucia_1", name: "Employment contract.pdf", kind: "contract", d: -380 },
      { id: "doc_lucia_2", name: "Work authorisation.pdf", kind: "id", d: -380, expiresD: 40 },
    ],
  },
  {
    id: "hstf_samuel",
    householdId: "hhs_asante",
    name: "Samuel Boateng",
    jobRole: "cook",
    jobTitle: "Family chef",
    employmentType: "part_time",
    status: "active",
    startD: -150,
    payMonthlyMinor: 310000,
    phone: "+1 415 555 0177",
    propertyIds: ["prop_asante_main", "prop_asante_lake"],
    schedule: [
      { weekday: "tue", start: "14:00", end: "20:00" },
      { weekday: "thu", start: "14:00", end: "20:00" },
      { weekday: "sat", start: "10:00", end: "18:00" },
    ],
    documents: [{ id: "doc_samuel_1", name: "Food handler certificate.pdf", kind: "certificate", d: -150, expiresD: 200 }],
  },
  {
    id: "hstf_david",
    householdId: "hhs_asante",
    name: "David Chen",
    jobRole: "driver",
    employmentType: "full_time",
    status: "on_leave",
    startD: -600,
    leaveUntilD: 6,
    payMonthlyMinor: 380000,
    login: "active",
    email: "david.chen@staff.example",
    propertyIds: ["prop_asante_main"],
    schedule: weekdays("07:00", "15:00"),
    documents: [{ id: "doc_david_1", name: "Driving licence.pdf", kind: "id", d: -600, expiresD: 300 }],
  },
  {
    id: "hstf_rob",
    householdId: "hhs_asante",
    name: "Rob Fischer",
    jobRole: "gardener",
    employmentType: "occasional",
    status: "active",
    startD: -90,
    propertyIds: ["prop_asante_lake"],
    schedule: [{ weekday: "fri", start: "09:00", end: "13:00" }],
    documents: [],
  },
  {
    id: "hstf_nina",
    householdId: "hhs_asante",
    name: "Nina Park",
    jobRole: "nanny",
    employmentType: "part_time",
    status: "ended",
    startD: -500,
    endD: -30,
    endReason: "Moved away",
    propertyIds: ["prop_asante_main"],
    schedule: [],
    documents: [{ id: "doc_nina_1", name: "Employment contract.pdf", kind: "contract", d: -500 }],
  },
  {
    id: "hstf_zsofi",
    householdId: "hhs_varga",
    name: "Zsófia Kiss",
    jobRole: "housekeeper",
    employmentType: "part_time",
    status: "active",
    startD: -4,
    login: "active",
    account: "u_zsofia",
    email: "zsofia.kiss@staff.example",
    propertyIds: ["prop_varga_flat"],
    schedule: [
      { weekday: "mon", start: "09:00", end: "13:00" },
      { weekday: "thu", start: "09:00", end: "13:00" },
    ],
    documents: [],
  },
  // Batch 4: the same person (account u_zsofia) also works for the Asante household: two separate staff records.
  {
    id: "hstf_zsofi_asante",
    householdId: "hhs_asante",
    name: "Zsófia Kiss",
    jobRole: "housekeeper",
    jobTitle: "Weekend cleaner",
    employmentType: "occasional",
    status: "active",
    startD: -40,
    login: "active",
    account: "u_zsofia",
    email: "zsofia.kiss@staff.example",
    propertyIds: ["prop_asante_lake"],
    schedule: [{ weekday: "sat", start: "09:00", end: "13:00" }],
    documents: [],
  },
  {
    id: "hstf_priscilla",
    householdId: "hhs_osei",
    name: "Priscilla Adjei",
    jobRole: "nanny",
    employmentType: "part_time",
    status: "active",
    startD: -80,
    propertyIds: ["prop_osei_home"],
    schedule: [
      { weekday: "mon", start: "08:00", end: "14:00" },
      { weekday: "wed", start: "08:00", end: "14:00" },
      { weekday: "fri", start: "08:00", end: "14:00" },
      { weekday: "sat", start: "10:00", end: "15:00" },
    ],
    documents: [],
  },
  {
    id: "hstf_gabor",
    householdId: "hhs_varga",
    name: "Gábor Tóth",
    jobRole: "driver",
    employmentType: "occasional",
    status: "invited",
    startD: 3,
    email: "gabor.t@staff.example",
    propertyIds: ["prop_varga_flat"],
    schedule: [],
    documents: [],
  },
];

export const seedStaffMessages: { id: string; householdId: string; staffId: string; fromId: string; body: string; minutesAgo: number }[] = [
  { id: "hmsg_1", householdId: "hhs_asante", staffId: "hstf_lucia", fromId: "u_adjoa", body: "Could you start with the guest room today? My sister arrives at 5.", minutesAgo: 300 },
  { id: "hmsg_2", householdId: "hhs_asante", staffId: "hstf_lucia", fromId: "hstf_lucia", body: "Of course. I'll have it ready by 2.", minutesAgo: 280 },
  { id: "hmsg_4", householdId: "hhs_asante", staffId: "hstf_zsofi_asante", fromId: "u_kofi", body: "This Saturday the lake house needs fresh sheets in all rooms, please.", minutesAgo: 900 },
  { id: "hmsg_5", householdId: "hhs_varga", staffId: "hstf_zsofi", fromId: "u_petra", body: "Thank you for Monday. The keys are with the concierge on Thursday.", minutesAgo: 2000 },
  { id: "hmsg_3", householdId: "hhs_asante", staffId: "hstf_samuel", fromId: "u_kofi", body: "We'll be 8 for dinner on Saturday at the lake house.", minutesAgo: 1440 },
];

// ---- Batch 2: work, groceries, meals, attendance and leave (Lite-shaped records) ----------------------------------

export const standaloneTasks: (SeedHcTask & { propertyId: string })[] = [
  { id: "htask_deepclean", householdId: "hhs_asante", propertyId: "prop_asante_main", title: "Weekly deep clean, upstairs", details: "Bedrooms, bathrooms and landing. Use the checklist.", assigneeId: "hstf_lucia", recurrence: { type: "weekly", weekdays: ["mon"], startD: -63, dueTime: "10:00" }, leaveRule: { mode: "reassign", fallbackPersonId: "u_kofi" }, requiresVerification: true, checklistTemplateId: "tpl_asante_deep", createdById: "u_adjoa", createdD: -63 },
  { id: "htask_laundry", householdId: "hhs_asante", propertyId: "prop_asante_main", title: "Laundry and ironing", assigneeId: "hstf_lucia", recurrence: { type: "weekdays", weekdays: ["mon", "wed", "fri"], startD: -90, dueTime: "11:00" }, leaveRule: { mode: "skip" }, requiresVerification: false, createdById: "u_adjoa", createdD: -90 },
  { id: "htask_mealprep", householdId: "hhs_asante", propertyId: "prop_asante_main", title: "Meal prep for the week", details: "Follow the meal plan. Label everything with the date.", assigneeId: "hstf_samuel", recurrence: { type: "weekly", weekdays: ["sat"], startD: -56, dueTime: "12:00" }, requiresVerification: false, createdById: "u_kofi", createdD: -56 },
  { id: "htask_lakeopen", householdId: "hhs_asante", propertyId: "prop_asante_lake", title: "Open the lake house for the weekend", details: "Heating on, beds made, fridge stocked for 8.", assigneeId: "hstf_samuel", recurrence: { type: "one_time", startD: 4, dueTime: "16:00" }, requiresVerification: true, checklistTemplateId: "tpl_asante_lake", createdById: "u_adjoa", createdD: -3 },
  { id: "htask_hedges", householdId: "hhs_asante", propertyId: "prop_asante_lake", title: "Trim hedges and clear the dock", assigneeId: "hstf_rob", recurrence: { type: "biweekly", weekdays: ["fri"], startD: -42, dueTime: "10:00" }, requiresVerification: false, createdById: "u_kofi", createdD: -42 },
  { id: "htask_pickup", householdId: "hhs_asante", propertyId: "prop_asante_main", title: "School pickup", details: "Pick up Yaw at 15:15 from the north gate.", assigneeId: "hstf_david", recurrence: { type: "weekdays", weekdays: ["mon", "tue", "wed", "thu", "fri"], startD: -120, dueTime: "15:00", skipD: [5] }, leaveRule: { mode: "reassign", fallbackPersonId: "u_kofi" }, requiresVerification: false, createdById: "u_adjoa", createdD: -120 },
  { id: "htask_filters", householdId: "hhs_asante", propertyId: "prop_asante_main", title: "Change the water filters", assigneeId: "hstf_lucia", recurrence: { type: "monthly", startD: -18, dueTime: "09:00" }, requiresVerification: true, createdById: "u_kofi", createdD: -50 },
  { id: "htask_pool", householdId: "hhs_asante", propertyId: "prop_asante_lake", title: "Check the boat cover and pump", assigneeId: "hstf_rob", recurrence: { type: "custom", interval: 10, unit: "day", startD: -20, dueTime: "11:00" }, requiresVerification: false, createdById: "u_kofi", createdD: -20 },
  { id: "htask_bins", householdId: "hhs_asante", propertyId: "prop_asante_main", title: "Take the bins out", assigneeId: "u_yaw", recurrence: { type: "weekly", weekdays: ["tue"], startD: -70, dueTime: "19:00" }, requiresVerification: false, createdById: "u_adjoa", createdD: -70 },
  { id: "htask_nursery", householdId: "hhs_asante", propertyId: "prop_asante_main", title: "Tidy the playroom", assigneeId: "hstf_lucia", recurrence: { type: "daily", startD: -200, dueTime: "15:00" }, requiresVerification: false, createdById: "u_adjoa", createdD: -200, archivedD: -30 },
  { id: "htask_varga_kitchen", householdId: "hhs_varga", propertyId: "prop_varga_flat", title: "Kitchen and bathrooms", assigneeId: "hstf_zsofi", recurrence: { type: "weekly", weekdays: ["mon", "thu"], startD: -4, dueTime: "09:30" }, requiresVerification: false, createdById: "u_petra", createdD: -4 },
];

export const standaloneOccurrenceState: { taskId: string; d: number; status: "in_progress" | "awaiting_verification" | "completed" | "verified" | "skipped"; byId?: string; atTime?: string; note?: string; ticks?: number[] }[] = [
  { taskId: "htask_laundry", d: -2, status: "completed", byId: "hstf_lucia", atTime: "12:10" },
  { taskId: "htask_filters", d: -18, status: "verified", byId: "hstf_lucia", atTime: "09:40" },
  { taskId: "htask_deepclean", d: -7, status: "awaiting_verification", byId: "hstf_lucia", atTime: "13:20", ticks: [0, 1, 2, 3] },
  { taskId: "htask_bins", d: -7, status: "completed", byId: "u_yaw", atTime: "19:05" },
  { taskId: "htask_mealprep", d: -5, status: "skipped", byId: "u_kofi", note: "We ate out all weekend." },
];

export const standaloneTemplates: SeedHcTemplate[] = [
  {
    id: "tpl_asante_deep",
    householdId: "hhs_asante",
    title: "Deep clean, upstairs",
    items: [
      { label: "Change bed linen in every bedroom", required: true },
      { label: "Scrub showers and toilets", required: true },
      { label: "Dust skirting boards and frames", required: false },
      { label: "Vacuum and mop the landing", required: true },
      { label: "Restock towels and soap", required: false },
    ],
  },
  {
    id: "tpl_asante_lake",
    householdId: "hhs_asante",
    title: "Open the lake house",
    items: [
      { label: "Turn the heating and water on", required: true },
      { label: "Make up the guest beds", required: true },
      { label: "Stock the fridge from the list", required: true },
      { label: "Sweep the deck", required: false },
    ],
  },
];

export const standaloneChecklists: SeedHcChecklist[] = [
  { id: "cl_asante_morning", householdId: "hhs_asante", title: "Morning routine", items: hcTemplates[0]!.items, assigneeId: "hstf_lucia", recurrence: { type: "weekdays", weekdays: ["mon", "tue", "wed", "thu", "fri"], startD: -60 }, leaveRule: { mode: "reassign", fallbackPersonId: "u_efua" }, fromTemplateId: "tpl_starter_morning", createdById: "u_adjoa", tickedToday: [0, 1] },
  { id: "cl_asante_lake", householdId: "hhs_asante", title: "Close the lake house", items: [{ label: "Heating to frost setting", required: true }, { label: "Empty the fridge", required: true }, { label: "Lock the boat shed", required: true }, { label: "Bins out", required: false }], assigneeId: "hstf_rob", recurrence: { type: "weekly", weekdays: ["sun"], startD: -30 }, createdById: "u_kofi" },
];

export const standaloneGroceries: SeedHcGrocery[] = [
  { id: "hgi_oatmilk", householdId: "hhs_asante", name: "Oat milk", quantity: 4, unit: "each", store: "Whole Foods", category: "dairy", priority: "normal", budgetLabel: "Weekly groceries", estimatedMinor: 1600, status: "requested", requestedById: "hstf_samuel", requestedD: 0, note: "Efua is dairy-free this month." },
  { id: "hgi_bleach", householdId: "hhs_asante", name: "Bathroom cleaner", quantity: 2, unit: "each", store: "Costco", category: "household", priority: "urgent", budgetLabel: "Household supplies", estimatedMinor: 1400, status: "requested", requestedById: "hstf_lucia", requestedD: 0 },
  { id: "hgi_salmon", householdId: "hhs_asante", name: "Salmon fillets", quantity: 1, unit: "kg", store: "Whole Foods", category: "meat_fish", priority: "normal", budgetLabel: "Weekly groceries", estimatedMinor: 3200, meal: { d: 2, meal: "dinner", title: "Miso salmon" }, status: "requested", requestedById: "hstf_samuel", requestedD: -1 },
  { id: "hgi_wine", householdId: "hhs_asante", name: "Sparkling water", quantity: 2, unit: "pack", store: "Costco", category: "pantry", priority: "low", budgetLabel: "Entertaining", estimatedMinor: 1800, status: "approved", requestedById: "u_efua", requestedD: -1, reviewedById: "u_adjoa" },
  { id: "hgi_coffee", householdId: "hhs_asante", name: "Coffee beans", quantity: 2, unit: "pack", store: "Trader Joe's", category: "pantry", priority: "normal", budgetLabel: "Weekly groceries", estimatedMinor: 2200, status: "approved", requestedById: "u_kofi", requestedD: -2, reviewedById: "u_adjoa" },
  { id: "hgi_berries", householdId: "hhs_asante", name: "Blueberries", quantity: 3, unit: "pack", store: "Whole Foods", category: "produce", priority: "normal", budgetLabel: "Weekly groceries", estimatedMinor: 1500, status: "on_list", requestedById: "hstf_samuel", requestedD: -2, reviewedById: "u_adjoa", listId: "hgl_week" },
  { id: "hgi_bread", householdId: "hhs_asante", name: "Sourdough loaf", quantity: 2, unit: "each", store: "Whole Foods", category: "bakery", priority: "normal", budgetLabel: "Weekly groceries", estimatedMinor: 1400, status: "on_list", requestedById: "hstf_samuel", requestedD: -2, reviewedById: "u_adjoa", listId: "hgl_week" },
  { id: "hgi_chicken", householdId: "hhs_asante", name: "Chicken thighs", quantity: 2, unit: "kg", store: "Whole Foods", category: "meat_fish", priority: "normal", budgetLabel: "Weekly groceries", estimatedMinor: 2600, meal: { d: 1, meal: "dinner", title: "Jollof rice with chicken" }, status: "on_list", requestedById: "hstf_samuel", requestedD: -2, reviewedById: "u_kofi", listId: "hgl_week" },
  { id: "hgi_rice_p", householdId: "hhs_asante", name: "Long-grain rice", quantity: 5, unit: "kg", store: "Costco", category: "pantry", priority: "normal", budgetLabel: "Weekly groceries", estimatedMinor: 1900, status: "purchased", requestedById: "hstf_samuel", requestedD: -9, reviewedById: "u_adjoa", listId: "hgl_last", actualMinor: 1750 },
  { id: "hgi_towels", householdId: "hhs_asante", name: "Paper towels", quantity: 2, unit: "pack", store: "Costco", category: "household", priority: "normal", budgetLabel: "Household supplies", estimatedMinor: 2400, status: "purchased", requestedById: "hstf_lucia", requestedD: -9, reviewedById: "u_adjoa", listId: "hgl_last", actualMinor: 2290 },
  { id: "hgi_cheese", householdId: "hhs_asante", name: "Cheese board selection", quantity: 1, unit: "each", store: "Costco", category: "dairy", priority: "normal", budgetLabel: "Entertaining", estimatedMinor: 4500, status: "purchased", requestedById: "u_kofi", requestedD: -9, reviewedById: "u_adjoa", listId: "hgl_last", actualMinor: 4990 },
  { id: "hgi_eggs", householdId: "hhs_asante", name: "Eggs", quantity: 2, unit: "dozen", store: "Costco", category: "dairy", priority: "normal", budgetLabel: "Weekly groceries", estimatedMinor: 900, status: "purchased", requestedById: "hstf_samuel", requestedD: -9, reviewedById: "u_adjoa", listId: "hgl_last", actualMinor: 880 },
  { id: "hgi_varga_bread", householdId: "hhs_varga", name: "Rye bread", quantity: 1, unit: "each", category: "bakery", priority: "normal", estimatedMinor: 400, status: "requested", requestedById: "hstf_zsofi", requestedD: 0 },
];

export const standaloneLists: SeedHcList[] = [
  { id: "hgl_week", householdId: "hhs_asante", title: "Weekly shop", shopperId: "hstf_lucia", store: "Whole Foods", dueD: 0, budgetMinor: 25000, status: "shopping" },
  { id: "hgl_last", householdId: "hhs_asante", title: "Costco run", shopperId: "hstf_samuel", store: "Costco", dueD: -9, status: "reconciled", receipt: { totalMinor: 9910, purchasedD: -9, fileName: "costco-receipt.pdf" }, expense: { amountMinor: 9910, paidBy: "household_card", d: -9 } },
];

/** Pantry: `lowAt` is the stock level at or below which the item shows as low. */
export const standaloneInventory: { id: string; householdId: string; name: string; quantity: number; unit: GroceryUnit; location: InventoryLocation; lastD?: number; lowAt?: number }[] = [
  { id: "hinv_rice", householdId: "hhs_asante", name: "Long-grain rice", quantity: 4, unit: "kg", location: "pantry", lastD: -9, lowAt: 2 },
  { id: "hinv_oil", householdId: "hhs_asante", name: "Olive oil", quantity: 0.5, unit: "l", location: "pantry", lastD: -35, lowAt: 1 },
  { id: "hinv_eggs", householdId: "hhs_asante", name: "Eggs", quantity: 6, unit: "each", location: "fridge", lastD: -9, lowAt: 12 },
  { id: "hinv_coffee", householdId: "hhs_asante", name: "Coffee beans", quantity: 0, unit: "pack", location: "pantry", lastD: -20, lowAt: 1 },
  { id: "hinv_peas", householdId: "hhs_asante", name: "Frozen peas", quantity: 3, unit: "pack", location: "freezer", lastD: -21, lowAt: 1 },
  { id: "hinv_towels", householdId: "hhs_asante", name: "Paper towels", quantity: 6, unit: "pack", location: "pantry", lastD: -9, lowAt: 2 },
  { id: "hinv_detergent", householdId: "hhs_asante", name: "Laundry detergent", quantity: 1, unit: "each", location: "other", lastD: -40, lowAt: 1 },
  { id: "hinv_flour", householdId: "hhs_asante", name: "Flour", quantity: 2, unit: "kg", location: "pantry", lastD: -30, lowAt: 1 },
];

/** Monthly grocery budgets by budget label (Chart.js: budget against spent). */
export const groceryBudgets: { householdId: string; label: string; monthlyMinor: number }[] = [
  { householdId: "hhs_asante", label: "Weekly groceries", monthlyMinor: 90000 },
  { householdId: "hhs_asante", label: "Household supplies", monthlyMinor: 20000 },
  { householdId: "hhs_asante", label: "Entertaining", monthlyMinor: 15000 },
];
/** Spent in earlier months (months ago → amount by label); the current month is worked out from purchases. */
export const groceryBudgetHistory: { householdId: string; monthsAgo: number; label: string; spentMinor: number }[] = [5, 4, 3, 2, 1].flatMap((monthsAgo, i) => [
  { householdId: "hhs_asante", monthsAgo, label: "Weekly groceries", spentMinor: [81200, 94300, 86500, 79800, 92100][i]! },
  { householdId: "hhs_asante", monthsAgo, label: "Household supplies", spentMinor: [15400, 18200, 22600, 16900, 19100][i]! },
  { householdId: "hhs_asante", monthsAgo, label: "Entertaining", spentMinor: [9800, 21500, 6400, 12800, 17300][i]! },
]);

export type SeedRecurringOrder = {
  id: string;
  householdId: string;
  title: string;
  store?: string;
  every: "week" | "two_weeks" | "month";
  weekday?: Weekday;
  nextD: number;
  shopperId: string;
  active: boolean;
  items: { name: string; quantity: number; unit: GroceryUnit; category: GroceryCategory; budgetLabel?: string; estimatedMinor?: number }[];
};
export const recurringOrders: SeedRecurringOrder[] = [
  {
    id: "ro_weekly_basics",
    householdId: "hhs_asante",
    title: "Weekly basics",
    store: "Whole Foods",
    every: "week",
    weekday: "mon",
    nextD: 3,
    shopperId: "hstf_lucia",
    active: true,
    items: [
      { name: "Milk", quantity: 2, unit: "l", category: "dairy", budgetLabel: "Weekly groceries", estimatedMinor: 700 },
      { name: "Bananas", quantity: 1, unit: "bunch", category: "produce", budgetLabel: "Weekly groceries", estimatedMinor: 300 },
      { name: "Sourdough loaf", quantity: 2, unit: "each", category: "bakery", budgetLabel: "Weekly groceries", estimatedMinor: 1400 },
      { name: "Eggs", quantity: 1, unit: "dozen", category: "dairy", budgetLabel: "Weekly groceries", estimatedMinor: 500 },
    ],
  },
  {
    id: "ro_monthly_supplies",
    householdId: "hhs_asante",
    title: "Cleaning supplies",
    store: "Costco",
    every: "month",
    nextD: 12,
    shopperId: "hstf_samuel",
    active: false,
    items: [
      { name: "Laundry detergent", quantity: 1, unit: "each", category: "household", budgetLabel: "Household supplies", estimatedMinor: 2200 },
      { name: "Paper towels", quantity: 2, unit: "pack", category: "household", budgetLabel: "Household supplies", estimatedMinor: 2400 },
    ],
  },
];

export const standaloneMeals: SeedHcMeal[] = [
  { householdId: "hhs_asante", d: 0, meal: "breakfast", title: "Overnight oats", servings: 5 },
  { householdId: "hhs_asante", d: 0, meal: "dinner", title: "Groundnut soup with rice", servings: 6, ingredients: [{ name: "Peanut butter", quantity: 1, unit: "each", category: "pantry" }, { name: "Chicken thighs", quantity: 1, unit: "kg", category: "meat_fish" }] },
  { householdId: "hhs_asante", d: 1, meal: "dinner", title: "Jollof rice with chicken", servings: 6, groceryRequested: true, ingredients: [{ name: "Chicken thighs", quantity: 2, unit: "kg", category: "meat_fish" }, { name: "Long-grain rice", quantity: 1, unit: "kg", category: "pantry" }] },
  { householdId: "hhs_asante", d: 2, meal: "dinner", title: "Miso salmon", servings: 5, groceryRequested: true, ingredients: [{ name: "Salmon fillets", quantity: 1, unit: "kg", category: "meat_fish" }] },
  { householdId: "hhs_asante", d: 3, meal: "lunch", title: "Kelewele and bean stew", servings: 5 },
];

/** Nutrition preferences per family member, used by meal planning and AI suggestions. */
export const nutritionPreferences: { householdId: string; personId: string; diets: string[]; allergies: string[]; dislikes: string[]; notes?: string }[] = [
  { householdId: "hhs_asante", personId: "u_adjoa", diets: ["Low sugar"], allergies: [], dislikes: ["Mushrooms"] },
  { householdId: "hhs_asante", personId: "u_kofi", diets: [], allergies: ["Shellfish"], dislikes: [] },
  { householdId: "hhs_asante", personId: "u_efua", diets: ["Dairy-free"], allergies: [], dislikes: ["Olives"], notes: "Dairy-free this month." },
  { householdId: "hhs_asante", personId: "u_yaw", diets: [], allergies: ["Peanuts"], dislikes: ["Spicy food"], notes: "Carries an EpiPen." },
  { householdId: "hhs_asante", personId: "u_abena", diets: ["Low salt"], allergies: [], dislikes: [] },
];

const week = (staffId: string, days: number[], inTime: string, outTime: string, late?: number[]): SeedHcAttendance[] =>
  days.map((d) => (d === 0 ? { staffId, d, inTime } : { staffId, d, inTime: late?.includes(d) ? inTime.replace(/:\d\d$/, ":25") : inTime, outTime }));
/** A week of timesheets. Day offsets on scheduled days only; the builder skips days that aren't worked. */
export const standaloneAttendance: SeedHcAttendance[] = [
  ...week("hstf_lucia", [0, -1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -11, -12, -13], "08:02", "16:05", [-3, -10]),
  ...week("hstf_samuel", [0, -1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -11, -12, -13], "14:00", "20:10"),
  ...week("hstf_rob", [0, -1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -11, -12, -13], "09:00", "13:05"),
  ...week("hstf_david", [-3, -4, -5, -6, -7, -8, -9, -10, -11, -12, -13], "07:00", "15:02"),
  ...week("hstf_zsofi", [0, -1, -2, -3], "09:00", "13:00"),
];

export const standaloneLeave: SeedHcLeave[] = [
  { id: "hlv_david_now", staffId: "hstf_david", type: "annual", startD: -2, endD: 6, partOfDay: "full", reason: "Family wedding in Accra.", status: "approved", createdD: -20, decidedById: "u_adjoa", decidedD: -19 },
  { id: "hlv_lucia_next", staffId: "hstf_lucia", type: "annual", startD: 10, endD: 12, partOfDay: "full", reason: "Long weekend with my kids.", status: "pending", createdD: -1 },
  { id: "hlv_samuel_sick", staffId: "hstf_samuel", type: "sick", startD: -12, endD: -12, partOfDay: "full", status: "approved", createdD: -12, decidedById: "u_kofi", decidedD: -12 },
  { id: "hlv_lucia_past", staffId: "hstf_lucia", type: "annual", startD: -40, endD: -38, partOfDay: "full", status: "approved", createdD: -60, decidedById: "u_adjoa", decidedD: -59 },
  { id: "hlv_rob_declined", staffId: "hstf_rob", type: "unpaid", startD: -16, endD: -16, partOfDay: "morning", status: "declined", createdD: -20, decidedById: "u_kofi", decidedD: -19, decisionReason: "We need the dock cleared before the storm." },
];

/** Yearly leave allowances in days. Taken and pending days are worked out from leave requests. */
export const leaveAllowances: { staffId: string; annual: number; sick: number; carriedOver?: number }[] = [
  { staffId: "hstf_lucia", annual: 15, sick: 10, carriedOver: 2 },
  { staffId: "hstf_samuel", annual: 10, sick: 5 },
  { staffId: "hstf_david", annual: 15, sick: 10 },
  { staffId: "hstf_rob", annual: 0, sick: 0 },
  { staffId: "hstf_zsofi", annual: 10, sick: 5 },
];

/** Meal ideas the mock "AI" picks from. `contains` is matched against allergies, dislikes and diets. */
export const mealIdeas: { key: string; title: string; meal: "breakfast" | "lunch" | "dinner"; contains: string[]; costMinor: number; ingredients: { name: string; quantity: number; unit: GroceryUnit; category: GroceryCategory }[] }[] = [
  { key: "jollof", title: "Jollof rice with grilled chicken", meal: "dinner", contains: ["spicy"], costMinor: 2400, ingredients: [{ name: "Long-grain rice", quantity: 1, unit: "kg", category: "pantry" }, { name: "Chicken thighs", quantity: 1.5, unit: "kg", category: "meat_fish" }, { name: "Tomatoes", quantity: 1, unit: "kg", category: "produce" }] },
  { key: "salmon_bowl", title: "Salmon rice bowls", meal: "dinner", contains: ["fish"], costMinor: 3600, ingredients: [{ name: "Salmon fillets", quantity: 1, unit: "kg", category: "meat_fish" }, { name: "Long-grain rice", quantity: 0.5, unit: "kg", category: "pantry" }, { name: "Cucumber", quantity: 2, unit: "each", category: "produce" }] },
  { key: "veg_curry", title: "Chickpea and spinach curry", meal: "dinner", contains: [], costMinor: 1500, ingredients: [{ name: "Chickpeas", quantity: 3, unit: "each", category: "pantry" }, { name: "Spinach", quantity: 2, unit: "pack", category: "produce" }, { name: "Long-grain rice", quantity: 0.5, unit: "kg", category: "pantry" }] },
  { key: "groundnut", title: "Groundnut soup", meal: "dinner", contains: ["peanuts"], costMinor: 2200, ingredients: [{ name: "Peanut butter", quantity: 1, unit: "each", category: "pantry" }, { name: "Chicken thighs", quantity: 1, unit: "kg", category: "meat_fish" }] },
  { key: "shrimp_pasta", title: "Garlic shrimp pasta", meal: "dinner", contains: ["shellfish", "dairy"], costMinor: 3200, ingredients: [{ name: "Shrimp", quantity: 0.5, unit: "kg", category: "meat_fish" }, { name: "Spaghetti", quantity: 1, unit: "pack", category: "pantry" }] },
  { key: "roast_veg", title: "Roast chicken with root vegetables", meal: "dinner", contains: [], costMinor: 2800, ingredients: [{ name: "Whole chicken", quantity: 1, unit: "each", category: "meat_fish" }, { name: "Carrots", quantity: 1, unit: "kg", category: "produce" }, { name: "Potatoes", quantity: 2, unit: "kg", category: "produce" }] },
  { key: "mushroom_risotto", title: "Mushroom risotto", meal: "dinner", contains: ["mushrooms", "dairy"], costMinor: 1900, ingredients: [{ name: "Arborio rice", quantity: 0.5, unit: "kg", category: "pantry" }, { name: "Mushrooms", quantity: 0.5, unit: "kg", category: "produce" }] },
  { key: "fish_tacos", title: "Fish tacos with slaw", meal: "dinner", contains: ["fish"], costMinor: 2600, ingredients: [{ name: "White fish fillets", quantity: 0.8, unit: "kg", category: "meat_fish" }, { name: "Tortillas", quantity: 2, unit: "pack", category: "bakery" }, { name: "Cabbage", quantity: 1, unit: "each", category: "produce" }] },
  { key: "bean_stew", title: "Red-red bean stew with plantain", meal: "lunch", contains: [], costMinor: 1300, ingredients: [{ name: "Black-eyed beans", quantity: 3, unit: "each", category: "pantry" }, { name: "Plantains", quantity: 4, unit: "each", category: "produce" }] },
  { key: "egg_fried_rice", title: "Egg fried rice", meal: "lunch", contains: ["eggs"], costMinor: 900, ingredients: [{ name: "Long-grain rice", quantity: 0.5, unit: "kg", category: "pantry" }, { name: "Eggs", quantity: 6, unit: "each", category: "dairy" }, { name: "Frozen peas", quantity: 1, unit: "pack", category: "frozen" }] },
  { key: "pancakes", title: "Banana oat pancakes", meal: "breakfast", contains: ["eggs", "sugar"], costMinor: 700, ingredients: [{ name: "Flour", quantity: 0.3, unit: "kg", category: "pantry" }, { name: "Bananas", quantity: 1, unit: "bunch", category: "produce" }] },
  { key: "porridge", title: "Hausa koko with bread", meal: "breakfast", contains: ["peanuts"], costMinor: 600, ingredients: [{ name: "Millet flour", quantity: 0.5, unit: "kg", category: "pantry" }, { name: "Sourdough loaf", quantity: 1, unit: "each", category: "bakery" }] },
];
