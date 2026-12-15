// Standalone HomeConnect (M3): households that need no camp, their subscription, family roles, properties and full
// staff management (docs/api-contract.md § Standalone HomeConnect). A Lite household (HomeConnect Lite inside a camp)
// is the same household id: its staff, tasks and grocery records are read in place, never copied.

import type { Money } from "../../types";
import type { BillingInterval, Invoice, SubscriptionStatus } from "../billing/types";
import type { EmploymentType, JobRole, ScheduleDay } from "../home-connect/types";

export type FamilyRole = "owner" | "manager" | "adult" | "teen" | "viewer";
export type HouseholdPermission =
  | "members.manage"
  | "staff.manage"
  | "staff.message"
  | "tasks.manage"
  | "groceries.approve"
  | "payroll.view"
  | "budgets.view"
  | "properties.manage"
  | "maintenance.view"
  | "assistant.use"
  | "billing.manage";
export type HouseholdPlanKey = "lite" | "home" | "family" | "estate";
export type HouseholdFeature = "hc.core" | "hc.roles" | "hc.staff_documents" | "hc.payroll" | "hc.multi_property" | "hc.ai";

export type HouseholdSubscription = {
  plan: HouseholdPlanKey;
  /** "none": a Lite household that has no subscription of its own yet (Lite comes with the camp). */
  status: SubscriptionStatus | "none";
  interval?: BillingInterval;
  price?: Money;
  renewsOn?: string;
  trialEndsOn?: string;
  paymentMethod?: { brand: string; last4: string; expMonth: number; expYear: number };
  limits: { properties: number | null; staff: number | null };
  version: number;
};

/** The household as the caller sees it: what the plan includes and what the caller's role allows. */
export type Household = {
  id: string;
  /** Readable URL slug (/homeconnect/[slug]); API paths use `id`. */
  slug: string;
  name: string;
  timeZone: string;
  currency: string;
  /** "camp_lite": HomeConnect Lite inside a camp. Camp residents keep that access after an upgrade. */
  origin: "standalone" | "camp_lite";
  camp?: { name: string; slug: string; houseNumber: string };
  /** Upgraded from Lite on this date; records kept in place. */
  upgradedOn?: string;
  subscription: HouseholdSubscription;
  features: HouseholdFeature[];
  viewer: { personId: string; name: string; role: FamilyRole; permissions: HouseholdPermission[] };
  counts: { members: number; staff: number; activeStaff: number; properties: number; tasks: number };
  version: number;
};

export type HouseholdListItem = Pick<Household, "id" | "slug" | "name" | "origin" | "camp" | "features"> & {
  plan: HouseholdPlanKey;
  status: HouseholdSubscription["status"];
  role: FamilyRole;
};

export type FamilyMember = {
  personId: string;
  name: string;
  email?: string;
  relation?: string;
  role: FamilyRole;
  status: "active" | "invited";
  isSelf: boolean;
  version: number;
};
export type MemberInput = { name: string; email: string; relation?: string; role: Exclude<FamilyRole, "owner"> };

export type RolePermissions = { role: FamilyRole; permissions: HouseholdPermission[]; editable: boolean; memberCount: number };

export type Property = {
  id: string;
  name: string;
  kind: "primary" | "holiday" | "rental" | "other";
  city: string;
  primary: boolean;
  staffIds: string[];
  taskCount: number;
  version: number;
};
export type PropertyInput = { name: string; kind: Property["kind"]; city: string };

export type HouseholdStaffStatus = "invited" | "active" | "on_leave" | "ended";
export type StaffDocument = { id: string; name: string; kind: "contract" | "id" | "certificate" | "other"; uploadedOn: string; expiresOn?: string };
export type HouseholdStaff = {
  id: string;
  name: string;
  jobRole: JobRole;
  jobTitle?: string;
  employmentType: EmploymentType;
  status: HouseholdStaffStatus;
  startDate: string;
  endDate?: string;
  endReason?: string;
  leaveUntil?: string;
  email?: string;
  phone?: string;
  propertyIds: string[];
  schedule: ScheduleDay[];
  /** Only when the plan includes hc.staff_documents. */
  documents?: StaffDocument[];
  /** "lite": the same record HomeConnect Lite created; "full": added in full HomeConnect. */
  source: "lite" | "full";
  /** Their Staff workspace login: not invited, invitation sent, or signed in. Pay lives in Payroll (one record). */
  login: { state: "not_invited" | "invited" | "active"; via?: "email" | "phone"; invitedAt?: string; lastSignInAt?: string };
  version: number;
};
export type StaffLoginInviteInput = { via: "email" | "phone"; email?: string; phone?: string };
export type StaffInviteInput = { name: string; jobRole: JobRole; employmentType: EmploymentType; email?: string; phone?: string; propertyIds: string[] };
export type StaffPatch = {
  jobRole?: JobRole;
  jobTitle?: string;
  employmentType?: EmploymentType;
  schedule?: ScheduleDay[];
  propertyIds?: string[];
  status?: HouseholdStaffStatus;
  leaveUntil?: string;
  endReason?: string;
};
/** The file is uploaded first (POST /uploads, scope "hh:<householdId>"); this attaches it to the staff member. */
export type StaffDocumentInput = { uploadId: string; name: string; kind: StaffDocument["kind"]; sizeBytes: number; contentType: string; expiresOn?: string };
export type StaffMessage = { id: string; from: { id: string; name: string; kind: "member" | "staff" }; body: string; at: string; mine: boolean };

export type HouseholdTask = {
  id: string;
  title: string;
  assignee: { id: string; name: string };
  propertyId?: string;
  repeat: string;
  nextDue?: string;
  source: "lite" | "full";
  version: number;
};

export type HouseholdPlanOption = {
  key: Exclude<HouseholdPlanKey, "lite">;
  name: string;
  monthly: Money;
  annual: Money;
  summary: string;
  trialDays: number;
  limits: { properties: number | null; staff: number | null };
  features: HouseholdFeature[];
  current: boolean;
};

export type UpgradePreview = {
  householdId: string;
  /** Records that stay as they are: same ids, nothing recreated. */
  kept: { label: string; count: number; examples: string[] }[];
  camp?: { name: string; houseNumber: string };
  plans: HouseholdPlanOption[];
};

export type HouseholdBilling = {
  subscription: HouseholdSubscription;
  plans: HouseholdPlanOption[];
  invoices: Invoice[];
};

export type CreateHouseholdInput = { name: string; timeZone: string; currency: string };
export type CheckoutInput = { plan: Exclude<HouseholdPlanKey, "lite">; interval: BillingInterval; returnUrl: string };

// ---- Staff workspace (Batch 4): the staff member's own view, signed in with their staff login ---------------------

/** A household this account works for. Only the account's own staff record; never another employer's records. */
export type StaffWorkplace = {
  householdId: string;
  slug: string;
  name: string;
  timeZone: string;
  currency: string;
  staffId: string;
  jobRole: JobRole;
  jobTitle?: string;
  employmentType: EmploymentType;
  status: "active" | "on_leave" | "ended";
  endDate?: string;
};
/** Family members the staff member may message: those whose role includes "Message staff". */
export type AuthorizedEmployer = { personId: string; name: string; role: FamilyRole };
export type StaffSelfProfile = {
  workplace: StaffWorkplace;
  startDate: string;
  schedule: ScheduleDay[];
  properties: { id: string; name: string; city: string }[];
  email?: string;
  phone?: string;
  employers: AuthorizedEmployer[];
};
export type StaffThread = { employers: AuthorizedEmployer[]; messages: StaffMessage[] };
