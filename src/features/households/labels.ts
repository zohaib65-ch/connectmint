// Display labels for standalone HomeConnect. Statuses map to StatusBadge keys; features never pick colours.

import type { StatusKey } from "@/components/shared/display/status";
import type { FamilyRole, HouseholdFeature, HouseholdPermission, HouseholdPlanKey, HouseholdStaffStatus, Property } from "@/lib/api/domains/households/types";

export const roleLabel: Record<FamilyRole, string> = { owner: "Owner", manager: "Manager", adult: "Adult", teen: "Teen", viewer: "Viewer" };
export const roleDescription: Record<FamilyRole, string> = {
  owner: "Everything, including family members and the plan.",
  manager: "Runs the household day to day.",
  adult: "Uses HomeConnect; manages what the owner allows.",
  teen: "Sees and ticks off tasks.",
  viewer: "Read only.",
};
export const ROLES: FamilyRole[] = ["owner", "manager", "adult", "teen", "viewer"];
export const ASSIGNABLE_ROLES = ROLES.filter((r) => r !== "owner") as Exclude<FamilyRole, "owner">[];

export const permissionLabel: Record<HouseholdPermission, { title: string; description: string }> = {
  "members.manage": { title: "Manage family members", description: "Add people and change roles. Owner only." },
  "billing.manage": { title: "Plan and billing", description: "Change the plan and pay. Owner only." },
  "staff.manage": { title: "Manage staff", description: "Invite, edit roles and schedules, end employment." },
  "staff.message": { title: "Message staff", description: "Send messages to staff." },
  "tasks.manage": { title: "Manage tasks", description: "Create, assign and move tasks between properties." },
  "groceries.approve": { title: "Approve groceries", description: "Approve or decline grocery requests." },
  "payroll.view": { title: "See payroll", description: "See staff pay." },
  "budgets.view": { title: "See budgets", description: "See household spending and budgets." },
  "properties.manage": { title: "Manage properties", description: "Add properties and assign staff to them." },
  "maintenance.view": { title: "View maintenance", description: "See recurring maintenance, jobs and vendors. Editing also needs Manage properties." },
  "assistant.use": { title: "Use the Household Assistant", description: "Ask the assistant and confirm its suggestions." },
};
/** The order rows appear in the permission matrix; owner-only rows last and locked. */
export const PERMISSIONS: HouseholdPermission[] = ["staff.manage", "staff.message", "tasks.manage", "groceries.approve", "payroll.view", "budgets.view", "properties.manage", "maintenance.view", "assistant.use", "members.manage", "billing.manage"];
export const OWNER_ONLY: HouseholdPermission[] = ["members.manage", "billing.manage"];

export const planLabel: Record<HouseholdPlanKey, string> = { lite: "HomeConnect Lite", home: "Home", family: "Family", estate: "Estate" };
export const featureLabel: Record<HouseholdFeature, string> = {
  "hc.core": "Tasks, groceries and staff",
  "hc.roles": "Family roles and permissions",
  "hc.staff_documents": "Staff documents",
  "hc.payroll": "Payroll",
  "hc.multi_property": "Multiple properties",
  "hc.ai": "AI meal planning and the Household Assistant",
};
/** The cheapest plan that includes a feature (PlanGate copy). */
export const featurePlanName: Record<HouseholdFeature, string> = { "hc.core": "Home", "hc.roles": "Home", "hc.staff_documents": "Family", "hc.payroll": "Family", "hc.multi_property": "Family", "hc.ai": "Family" };

export const staffStatusBadge: Record<HouseholdStaffStatus, { status: StatusKey; label: string }> = {
  active: { status: "active", label: "Active" },
  on_leave: { status: "on_leave", label: "On leave" },
  invited: { status: "invited", label: "Invited" },
  ended: { status: "ended", label: "Ended" },
};

export const propertyKindLabel: Record<Property["kind"], string> = { primary: "Main home", holiday: "Holiday home", rental: "Rental", other: "Other" };
export const docKindLabel = { contract: "Contract", id: "ID", certificate: "Certificate", other: "Other" } as const;

export const can = (h: { viewer: { permissions: string[] } }, p: HouseholdPermission) => h.viewer.permissions.includes(p);
export const hasFeature = (h: { features: string[] }, f: HouseholdFeature) => h.features.includes(f);

// Onboarding steps live here (not in the client wizard) so the server page can read them.
export const ONBOARDING_STEPS = [
  { id: "household", label: "Household" },
  { id: "family", label: "Family" },
  { id: "properties", label: "Properties" },
  { id: "staff", label: "Staff" },
  { id: "finish", label: "Finish" },
];
export type OnboardingStep = "household" | "family" | "properties" | "staff" | "finish";

// ---- Household operations (M3 Batch 3) ----------------------------------------------------------------------------

export const budgetCategoryLabel = { groceries: "Groceries", staff: "Staff pay", maintenance: "Maintenance", utilities: "Utilities", other: "Other" } as const;
export const BUDGET_CATEGORIES = Object.keys(budgetCategoryLabel) as (keyof typeof budgetCategoryLabel)[];
export const spendSourceLabel = { groceries: "Grocery lists", payroll: "Payroll", maintenance: "Maintenance jobs", manual: "Added by hand" } as const;
export const payBasisLabel = { salary: "Salary", hourly: "Hourly" } as const;
export const payCadenceLabel = { weekly: "Weekly", biweekly: "Every 2 weeks", monthly: "Monthly" } as const;
export const paymentMethodLabel = { bank_transfer: "Bank transfer", cash: "Cash", mobile_money: "Mobile money", cheque: "Cheque" } as const;
export const adjustmentKindLabel = { bonus: "Bonus", deduction: "Deduction", advance: "Advance" } as const;
export const payPeriodBadge = {
  draft: { status: "draft", label: "Draft" },
  approved: { status: "approved", label: "Approved, to pay" },
  paid: { status: "paid", label: "Paid" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;
export const paymentBadge = {
  unpaid: { status: "pending", label: "Not paid" },
  paid: { status: "paid", label: "Paid" },
  failed: { status: "declined", label: "Failed" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;
export const vendorServiceLabel = {
  hvac: "Heating and cooling",
  plumbing: "Plumbing",
  electrical: "Electrical",
  cleaning: "Cleaning",
  garden: "Garden",
  pool: "Pool",
  pest: "Pest control",
  appliance: "Appliances",
  general: "General repairs",
  other: "Other",
} as const;
export const maintenanceBadge = {
  overdue: { status: "overdue", label: "Overdue" },
  due_soon: { status: "pending", label: "Due soon" },
  scheduled: { status: "scheduled", label: "Scheduled" },
  paused: { status: "inactive", label: "Paused" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;
export const everyLabel = (every: number, unit: "week" | "month" | "year") => (every === 1 ? `Every ${unit}` : `Every ${every} ${unit}s`);
export const rewardKindLabel = { perfect_attendance: "Perfect attendance", tasks_completed: "Tasks completed", custom: "Given by hand" } as const;
export const bonusBadge = {
  pending: { status: "pending", label: "Waiting for approval" },
  approved: { status: "approved", label: "Approved" },
  declined: { status: "declined", label: "Declined" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;

/** Decimal text ("12.50") to minor units; null when it isn't a non-negative amount. */
export function toMinor(text: string): number | null {
  const t = text.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}
export const fromMinor = (minor: number | undefined) => (minor === undefined ? "" : (minor / 100).toFixed(2).replace(/\.00$/, ""));

// ---- Staff hiring, Staff workspace and CampConnect (M3 Batch 4) ---------------------------------------------------

export const availabilityLabel = { full_time: "Full time", part_time: "Part time", live_in: "Live-in", occasional: "Occasional" } as const;
/** The full hiring flow; Search and View profile happen in the directory, the rest on the hiring record. */
export const HIRING_STEPS = [
  { id: "search", label: "Search" },
  { id: "profile", label: "View profile" },
  { id: "contact", label: "Contact request" },
  { id: "consent", label: "Candidate consent" },
  { id: "interview", label: "Interview" },
  { id: "checks", label: "Reference and qualification checks" },
  { id: "offer", label: "Offer" },
  { id: "assignment", label: "Household assignment" },
] as const;
export const hiringStageLabel = { consent: "Waiting for consent", interview: "Interview", checks: "Checks", offer: "Offer", assignment: "Ready to assign" } as const;
export const applicationBadge = {
  open: { status: "in_progress", label: "In progress" },
  hired: { status: "accepted", label: "Joined your household" },
  closed: { status: "closed", label: "Closed" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;
export const closeReasonLabel = { candidate_declined: "The candidate declined", not_selected: "Not selected after interview", offer_declined: "The offer was declined", withdrawn: "You stopped hiring" } as const;
export const checkBadge = {
  pending: { status: "pending", label: "To check" },
  verified: { status: "verified", label: "Verified" },
  failed: { status: "declined", label: "Didn’t pass" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;
export const interviewModeLabel = { in_person: "In person", video: "Video call", phone: "Phone call" } as const;
export const providerKindLabel = { agency: "Agency", independent: "Independent" } as const;
/** Every step is a person's; shown on hiring screens. */
export const NO_AI_HIRING = "The Household Assistant never contacts, interviews or hires anyone. Each step here is done by a person in your household.";

export const workplaceBadge = {
  active: { status: "active", label: "Working" },
  on_leave: { status: "on_leave", label: "On leave" },
  ended: { status: "ended", label: "Ended" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;

export const campShareLabel = {
  staff_schedule_times: { title: "Staff working times", description: "When someone is working at your home, shown as “Household staff working”. No names." },
  staff_names: { title: "Staff first names", description: "Adds first names to those times, like “Priscilla working”." },
  staff_leave: { title: "Staff days away", description: "Days a staff member is on approved leave. No reason or leave type." },
} as const;
export const CAMP_SHARE_KEYS = Object.keys(campShareLabel) as (keyof typeof campShareLabel)[];
/** Never shareable with a camp, whatever is approved. */
export const NEVER_SHARED = ["Private household conversations and staff messages", "Payroll, pay records and bonuses", "Staff documents and personal details", "Grocery lists, receipts and spending", "Family members and their roles"];
