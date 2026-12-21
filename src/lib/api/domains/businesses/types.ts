// Standalone BusinessConnect (M4): business workspaces that need no camp. A business has its own subscription tier,
// modules it can turn on or off, locations, members with business roles and a fine-grained permission grid
// (docs/api-contract.md § BusinessConnect). Every business-scoped call answers 404 to anyone who isn't a member.

import type { Money } from "../../types";
import type { BillingInterval, Invoice, SubscriptionStatus } from "../billing/types";

export type BusinessRole = "owner" | "admin" | "manager" | "employee" | "contractor" | "finance" | "customer";

export type BusinessPermission =
  | "workspace.manage"
  | "billing.manage"
  | "members.manage"
  | "roles.manage"
  | "locations.manage"
  | "team.view"
  | "team.manage"
  | "leave.approve"
  | "performance.manage"
  | "tasks.view"
  | "tasks.manage"
  | "clients.view"
  | "clients.manage"
  | "bookings.view"
  | "bookings.manage"
  | "schedule.view"
  | "schedule.manage"
  | "finance.view"
  | "finance.manage"
  | "reports.view"
  | "messages.use"
  | "inventory.view"
  | "inventory.manage"
  | "purchasing.approve"
  | "documents.view"
  | "documents.manage"
  | "portal.use";

export type BusinessPlanKey = "starter" | "team" | "pro" | "enterprise";

/** What a plan can include. Modules a business can switch on or off are the first eleven. */
export type BusinessFeature =
  | "tasks"
  | "clients"
  | "bookings"
  | "messaging"
  | "scheduling"
  | "timesheets"
  | "invoicing"
  | "reports"
  | "inventory"
  | "automation"
  | "ai"
  | "multi_manager"
  | "advanced_permissions"
  | "integrations"
  | "consolidated_reporting";
export type BusinessModule = Extract<BusinessFeature, "tasks" | "clients" | "bookings" | "messaging" | "scheduling" | "timesheets" | "invoicing" | "reports" | "inventory" | "automation" | "ai">;

export type BusinessSubscription = {
  plan: BusinessPlanKey;
  status: SubscriptionStatus;
  interval: BillingInterval;
  price?: Money;
  renewsOn?: string;
  trialEndsOn?: string;
  paymentMethod?: { brand: string; last4: string; expMonth: number; expYear: number };
  limits: BusinessLimits;
  /** Set after a downgrade: what was turned off, and until when its records stay exportable. */
  downgrade?: { from: BusinessPlanKey; on: string; lockedFeatures: BusinessFeature[]; retainedUntil: string };
  version: number;
};
export type BusinessLimits = { locations: number | null; members: number | null; managersPerLocation: number | null };

export type BusinessLocation = {
  id: string;
  name: string;
  address: string;
  city: string;
  timeZone: string;
  /** Over the plan's location limit after a downgrade: records are kept and readable; new work can't be added. */
  paused: boolean;
  memberCount: number;
  managerIds: string[];
  openTasks: number;
  upcomingBookings: number;
  /** Staff must scan the site's QR poster to clock in here ("Clock in without scanning" is refused). Default off. */
  qrRequired: boolean;
  version: number;
};
export type LocationInput = { name: string; address: string; city: string; timeZone: string; qrRequired?: boolean };

/** The business as the caller sees it: plan features, switched-on modules and the caller's role and permissions. */
export type Business = {
  id: string;
  /** /business/[slug]; API paths use `id`. */
  slug: string;
  name: string;
  industry: string;
  timeZone: string;
  currency: string;
  createdOn: string;
  subscription: BusinessSubscription;
  /** Plan features (what the plan includes). */
  features: BusinessFeature[];
  /** Modules the business has switched on (always a subset of `features`). */
  modules: BusinessModule[];
  viewer: { personId: string; memberId: string; name: string; role: BusinessRole; permissions: BusinessPermission[]; locationIds: string[] };
  locations: BusinessLocation[];
  counts: { members: number; activeMembers: number; locations: number; clients: number };
  version: number;
};

export type BusinessListItem = Pick<Business, "id" | "slug" | "name" | "industry"> & {
  plan: BusinessPlanKey;
  status: SubscriptionStatus;
  role: BusinessRole;
  locations: number;
};

export type MemberStatus = "invited" | "active" | "on_leave" | "ended";
export type EmploymentKind = "full_time" | "part_time" | "contract" | "client";

export type OnboardingItem = { id: string; label: string; done: boolean; doneOn?: string };
export type TrainingRecord = { id: string; course: string; status: "assigned" | "in_progress" | "completed" | "overdue"; dueOn?: string; completedOn?: string };
export type MemberDocument = { id: string; name: string; kind: "contract" | "id" | "certificate" | "policy" | "other"; uploadedOn: string; expiresOn?: string; url?: string };
export type LeaveRequest = {
  id: string;
  memberId: string;
  memberName: string;
  kind: "annual" | "sick" | "unpaid" | "other";
  from: string;
  to: string;
  days: number;
  status: "pending" | "approved" | "declined" | "cancelled";
  note?: string;
  decidedBy?: string;
  version: number;
};
export type PerformanceReview = { id: string; period: string; rating: 1 | 2 | 3 | 4 | 5; summary: string; reviewer: string; on: string };
export type PerformanceGoal = { id: string; title: string; progress: number; dueOn?: string };

export type BusinessMember = {
  id: string;
  personId?: string;
  name: string;
  email: string;
  phone?: string;
  jobTitle: string;
  role: BusinessRole;
  employment: EmploymentKind;
  status: MemberStatus;
  locationIds: string[];
  startDate: string;
  isSelf: boolean;
  /** Only for the member themselves or someone with team.manage. */
  detail?: MemberDetail;
  version: number;
};
export type MemberDetail = {
  onboarding: OnboardingItem[];
  training: TrainingRecord[];
  documents: MemberDocument[];
  leave: LeaveRequest[];
  leaveBalance: { annual: number; sick: number; usedAnnual: number; usedSick: number };
  reviews: PerformanceReview[];
  goals: PerformanceGoal[];
  emergencyContact?: string;
};
/** `clientId`: required for the Customer Portal role, which only ever sees that client's bookings and invoices. */
export type MemberInviteInput = { name: string; email: string; jobTitle: string; role: Exclude<BusinessRole, "owner">; employment: EmploymentKind; locationIds: string[]; clientId?: string };
export type MemberPatch = { role?: Exclude<BusinessRole, "owner">; jobTitle?: string; employment?: EmploymentKind; locationIds?: string[]; status?: Exclude<MemberStatus, "invited"> };

export type RoleGrant = { role: BusinessRole; permissions: BusinessPermission[]; editable: boolean; memberCount: number };

/** "review": the assignee finished work that needs a manager's approval (requiresApproval). */
export type BusinessTaskStatus = "open" | "in_progress" | "review" | "done";
export type ChecklistItem = { id: string; label: string; done: boolean; doneBy?: string };
export type BusinessTask = {
  id: string;
  title: string;
  description?: string;
  locationId: string;
  assignee?: { id: string; name: string };
  dueOn?: string;
  priority: "low" | "normal" | "high";
  status: BusinessTaskStatus;
  clientId?: string;
  projectId?: string;
  projectName?: string;
  /** Made by a recurring checklist. */
  recurringId?: string;
  checklist: ChecklistItem[];
  requiresApproval: boolean;
  /** Set when the work was approved, or sent back with a note. */
  review?: { by: string; on: string; outcome: "approved" | "returned"; note?: string };
  version: number;
};
export type TaskInput = {
  title: string;
  locationId: string;
  assigneeId?: string;
  dueOn?: string;
  priority: BusinessTask["priority"];
  description?: string;
  projectId?: string;
  requiresApproval?: boolean;
  checklist?: string[];
};

export type BusinessProject = {
  id: string;
  name: string;
  description?: string;
  locationId: string;
  clientId?: string;
  clientName?: string;
  lead?: { id: string; name: string };
  dueOn?: string;
  status: "active" | "on_hold" | "done";
  counts: { total: number; done: number; review: number; overdue: number };
  version: number;
};
export type ProjectInput = { name: string; description?: string; locationId: string; clientId?: string; leadId?: string; dueOn?: string };

export type RecurrenceRule = { every: "day" | "week" | "month"; /** 0 = Sunday … 6 = Saturday (weekly). */ weekdays?: number[]; /** 1–28 (monthly). */ dayOfMonth?: number };
export type RecurringChecklist = {
  id: string;
  title: string;
  locationId: string;
  assignee?: { id: string; name: string };
  items: string[];
  repeat: RecurrenceRule;
  requiresApproval: boolean;
  active: boolean;
  nextDueOn: string;
  lastRun?: { taskId: string; dueOn: string; status: BusinessTaskStatus };
  version: number;
};
export type RecurringInput = { title: string; locationId: string; assigneeId?: string; items: string[]; repeat: RecurrenceRule; requiresApproval: boolean };

export type BusinessClient = {
  id: string;
  name: string;
  contact: string;
  email: string;
  phone?: string;
  locationId: string;
  status: "active" | "lead" | "inactive";
  bookings: number;
  lifetimeMinor: number;
  /** A Customer Portal login is linked to this client. */
  portal: boolean;
  address?: string;
  /** Open follow-ups for this client; `overdue` of them are past their date. */
  followUps: { open: number; overdue: number };
  /** Unpaid invoice balance. */
  balanceMinor: number;
  version: number;
};
export type ClientInput = { name: string; contact: string; email: string; phone?: string; address?: string; locationId: string; status: BusinessClient["status"] };

export type BusinessBooking = {
  id: string;
  clientId: string;
  clientName: string;
  service: string;
  locationId: string;
  start: string;
  end: string;
  staff?: { id: string; name: string };
  status: "requested" | "confirmed" | "completed" | "cancelled";
  price: Money;
  /** The work order (job) for this visit, when there is one. */
  job?: { id: string; number: string; status: JobStatus };
  version: number;
};
export type BookingInput = { clientId: string; service: string; locationId: string; date: string; startTime: string; durationMinutes: number; staffId?: string; priceMinor: number };

export type BusinessShift = { id: string; memberId: string; memberName: string; locationId: string; start: string; end: string; role: string; note?: string; version: number };

// ---- Scheduling and attendance (M4 Batch 2) -------------------------------------------------------------------------

/** Per business, data-driven: every shift change, swap and timesheet is checked against these. */
export type ScheduleRules = {
  maxHoursPerDay: number;
  maxHoursPerWeek: number;
  /** Hours in a week after which time counts as overtime. */
  overtimeAfterHours: number;
  /** Shortest gap between two shifts for one person. */
  minRestHours: number;
  /** Fewest people on shift per location on an open day (coverage alert). */
  minStaffPerDay: number;
  /** Days the business is open (0 = Sunday … 6 = Saturday). */
  openDays: number[];
  /** Minutes after a shift starts before a missing clock-in shows as late. */
  lateAfterMinutes: number;
};
export type ScheduleConflictCode = "overlap" | "on_leave" | "leave_pending" | "max_day" | "max_week" | "rest" | "not_at_location" | "inactive";
export type ScheduleConflict = { code: ScheduleConflictCode; message: string; /** Warnings don't block (pending leave). */ blocking: boolean };
export type ScheduleAlert = { id: string; kind: "overtime" | "coverage" | "late"; tone: "attention" | "danger"; title: string; detail: string; date?: string; memberId?: string; locationId?: string };
export type ScheduleLeave = { id: string; memberId: string; memberName: string; kind: LeaveRequest["kind"]; from: string; to: string; status: "pending" | "approved" };
export type ScheduleStaff = { id: string; name: string; jobTitle: string; locationIds: string[]; scheduledMinutes: number; overtimeMinutes: number };
/** GET /schedule?from=&to=&location=: one week (or day) of the rota with leave, alerts and the rules. */
export type BusinessSchedule = {
  from: string;
  to: string;
  shifts: BusinessShift[];
  leave: ScheduleLeave[];
  staff: ScheduleStaff[];
  rules: ScheduleRules;
  alerts: ScheduleAlert[];
  /** Pending swaps the viewer can decide (managers) or asked for (staff). */
  pendingSwaps: number;
};
export type ShiftInput = { memberId: string; locationId: string; date: string; startTime: string; endTime: string; note?: string };

export type TimeEntry = {
  id: string;
  memberId: string;
  memberName: string;
  locationId: string;
  shiftId?: string;
  clockIn: string;
  clockOut?: string;
  method: "app" | "qr" | "manager";
  breakMinutes: number;
  late: boolean;
};
/** One person's week. Opened by clock-ins; staff submit it, a manager approves or sends it back. */
export type Timesheet = {
  id: string;
  memberId: string;
  memberName: string;
  weekStart: string;
  weekEnd: string;
  entries: TimeEntry[];
  scheduledMinutes: number;
  workedMinutes: number;
  overtimeMinutes: number;
  status: "open" | "submitted" | "approved" | "rejected";
  decision?: { by: string; on: string; note?: string };
  version: number;
};
/** Now: the viewer's open clock-in, their next or current shift, and where they can clock in. */
export type ClockState = { open: TimeEntry | null; shift: BusinessShift | null; locations: { id: string; name: string; qrRequired: boolean }[]; today: TimeEntry[] };
export type ClockInInput = { locationId: string; method: "app" | "qr"; code?: string };
export type CheckInPoster = { locationId: string; locationName: string; code: string; qrUrl: string; checkInUrl: string };

export type ShiftSwap = {
  id: string;
  shift: BusinessShift;
  from: { id: string; name: string };
  /** Empty: offered to anyone at the location (the first to accept takes it). */
  to?: { id: string; name: string };
  reason?: string;
  status: "pending" | "approved" | "declined" | "cancelled";
  requestedAt: string;
  decision?: { by: string; on: string; note?: string };
  /** Checked against the rules for the person taking the shift; blocking ones stop approval. */
  conflicts: ScheduleConflict[];
  version: number;
};
export type SwapInput = { shiftId: string; toMemberId?: string; reason?: string };

export type ScheduleChange = {
  id: string;
  at: string;
  by: string;
  kind: "shift_added" | "shift_changed" | "shift_removed" | "swap_approved" | "swap_declined" | "timesheet_approved" | "timesheet_returned" | "blocked";
  summary: string;
};

export type BusinessAlert = { id: string; tone: "info" | "attention" | "danger"; title: string; detail: string; href: string };

/**
 * Team conversations, separate from camp and household messaging. location: everyone at a location; group: chosen
 * people; channel: announcements to the whole business (only managers post); direct: two people.
 */
export type BusinessThreadKind = "location" | "group" | "channel" | "direct";
export type BusinessThread = {
  id: string;
  title: string;
  kind: BusinessThreadKind;
  description?: string;
  locationId?: string;
  memberCount: number;
  /** False in a channel for people who can only read it. */
  canPost: boolean;
  unread: number;
  lastAt?: string;
  lastBody?: string;
};
export type BusinessAttachment = { id: string; name: string; url: string; kind: "image" | "video" | "audio" | "file"; size: number; durationSeconds?: number };
export type BusinessPoll = {
  id: string;
  question: string;
  options: { id: string; label: string; votes: number }[];
  multiple: boolean;
  closed: boolean;
  myVotes: string[];
  totalVoters: number;
};
export type BusinessMessage = {
  id: string;
  threadId: string;
  from: { id: string; name: string };
  body: string;
  at: string;
  editedAt?: string;
  deleted?: boolean;
  mine: boolean;
  attachments: BusinessAttachment[];
  reactions: { emoji: string; count: number; mine: boolean }[];
  replyTo?: { id: string; authorName: string; excerpt: string };
  poll?: BusinessPoll;
};
export type BusinessThreadDetail = { thread: BusinessThread; messages: BusinessMessage[]; members: { id: string; name: string }[]; lastReadId?: string };
export type MessageInput = { body: string; replyToId?: string; attachments?: { uploadId: string; name: string; contentType: string; size: number; durationSeconds?: number }[] };
export type ThreadInput = { kind: "group" | "channel" | "direct"; title?: string; description?: string; memberIds: string[] };
export type PollInput = { question: string; options: string[]; multiple: boolean };

/** One response for the dashboard; each block is null when the viewer's role or the plan doesn't include it. */
export type BusinessDashboard = {
  today: string;
  locationId: string | null;
  kpis: {
    revenueThisMonth: Money | null;
    revenueLastMonth: Money | null;
    bookingsThisWeek: number | null;
    taskCompletion: number | null;
    utilisation: number | null;
  };
  onDuty: BusinessShift[] | null;
  upcomingShifts: BusinessShift[] | null;
  openTasks: BusinessTask[] | null;
  /** Leave plus counts of other things waiting for the viewer: swaps and timesheets (schedule.manage), finished work (tasks.manage). */
  approvals: { leave: LeaveRequest[]; swaps: number; timesheets: number; reviews: number } | null;
  bookingsToday: BusinessBooking[] | null;
  bookingsByDay: { date: string; count: number }[] | null;
  revenueByMonth: { month: string; amountMinor: number }[] | null;
  invoiceStatus: { status: ClientInvoice["status"]; count: number; amount: Money }[] | null;
  unread: { total: number; threads: BusinessThread[] } | null;
  alerts: BusinessAlert[];
  mine: { shifts: BusinessShift[]; tasks: BusinessTask[]; leave: LeaveRequest[]; training: TrainingRecord[] } | null;
  portal: { client: BusinessClient; bookings: BusinessBooking[]; invoices: ClientInvoice[] } | null;
};

export type BusinessPlanOption = {
  key: BusinessPlanKey;
  name: string;
  monthly: Money;
  annual: Money;
  summary: string;
  trialDays: number;
  limits: BusinessLimits;
  features: BusinessFeature[];
  current: boolean;
};
export type BusinessBilling = { subscription: BusinessSubscription; plans: BusinessPlanOption[]; invoices: Invoice[] };
export type PlanChangePreview = {
  plan: BusinessPlanKey;
  direction: "upgrade" | "downgrade" | "same";
  gained: BusinessFeature[];
  lost: BusinessFeature[];
  /** Records behind each lost feature: kept, read-only, exportable until `retainedUntil`. */
  retained: { feature: BusinessFeature; label: string; count: number }[];
  pausedLocations: string[];
  retainedUntil: string;
};

export type CreateBusinessInput = { name: string; industry: string; timeZone: string; currency: string; location: LocationInput };
export type BusinessCheckoutInput = { plan: BusinessPlanKey; interval: BillingInterval; returnUrl: string };
export type BusinessSettingsInput = { name: string; industry: string };

/** GET /me/workspaces: every workspace the one identity can open, each with its own role. */
export type Workspace = {
  kind: "camp" | "household" | "business";
  id: string;
  name: string;
  href: string;
  roleLabel: string;
  detail: string;
};

// ---- Customers, services and money (M4 Batch 3) ---------------------------------------------------------------------

/** One recorded change of state on a quote, invoice or work order (the audit trail; never edited or deleted). */
export type AuditEntry = { id: string; at: string; by: string; from?: string; to: string; note?: string };

export type ClientContact = { id: string; name: string; role?: string; email?: string; phone?: string; primary: boolean };
export type ClientContactInput = { name: string; role?: string; email?: string; phone?: string; primary: boolean };
export type ClientNote = { id: string; body: string; by: string; at: string };
export type ClientActivityKind = "booking" | "job" | "quote" | "invoice" | "payment" | "note" | "appointment" | "inquiry" | "request";
/** One line of a client's history, newest first. `href` opens the record. */
export type ClientActivity = { id: string; kind: ClientActivityKind; at: string; title: string; detail?: string; status?: string; href?: string };

export type FollowUp = {
  id: string;
  title: string;
  clientId?: string;
  clientName?: string;
  inquiryId?: string;
  dueOn: string;
  assignee?: { id: string; name: string };
  note?: string;
  status: "open" | "done";
  /** Open and its date has passed (shown as a reminder on the dashboard). */
  overdue: boolean;
  doneOn?: string;
  version: number;
};
export type FollowUpInput = { title: string; clientId?: string; inquiryId?: string; dueOn: string; assigneeId?: string; note?: string };

export type InquiryChannel = "web" | "phone" | "email" | "walk_in" | "portal";
export type Inquiry = {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  clientId?: string;
  locationId: string;
  channel: InquiryChannel;
  serviceName?: string;
  message: string;
  receivedAt: string;
  status: "new" | "contacted" | "won" | "lost";
  assignee?: { id: string; name: string };
  version: number;
};
export type InquiryInput = { name: string; email?: string; phone?: string; locationId: string; channel: InquiryChannel; serviceName?: string; message: string };

export type Appointment = {
  id: string;
  clientId: string;
  clientName: string;
  title: string;
  kind: "consultation" | "site_survey" | "review" | "other";
  locationId: string;
  start: string;
  end: string;
  staff?: { id: string; name: string };
  status: "scheduled" | "done" | "cancelled";
  note?: string;
  version: number;
};
export type AppointmentInput = { clientId: string; title: string; kind: Appointment["kind"]; date: string; startTime: string; durationMinutes: number; staffId?: string; note?: string };

/** GET /clients/{id}: the profile with contacts, notes, follow-ups, appointments and the full history. */
export type ClientProfile = {
  client: BusinessClient;
  contacts: ClientContact[];
  notes: ClientNote[];
  followUps: FollowUp[];
  appointments: Appointment[];
  history: ClientActivity[];
  totals: { bookings: number; jobs: number; quotes: number; invoiced: Money; paid: Money; balance: Money };
};

// Services and work

export type ServiceItem = {
  id: string;
  name: string;
  description?: string;
  category: string;
  minutes: number;
  price: Money;
  /** Tax rate in basis points (500 = 5%). */
  taxRateBps: number;
  active: boolean;
  /** Forms attached to every job for this service. */
  formIds: string[];
  version: number;
};
export type ServiceInput = { name: string; description?: string; category: string; minutes: number; priceMinor: number; taxRateBps: number; formIds: string[]; active: boolean };

export type Resource = { id: string; name: string; kind: "vehicle" | "equipment"; locationId: string };

export type JobStatus = "requested" | "scheduled" | "dispatched" | "in_progress" | "completed" | "verified";
export type JobCheckIn = { id: string; member: { id: string; name: string }; at: string; outAt?: string; method: "qr" | "app" };
export type FormAnswer = { fieldId: string; label: string; value: string };
export type FormResponse = { id: string; by: string; byCustomer: boolean; at: string; answers: FormAnswer[] };
/** A form on a job, with its response once filled in. */
export type JobForm = { formId: string; name: string; attachTo: DigitalForm["attachTo"]; audience: DigitalForm["audience"]; fields: FormField[]; response?: FormResponse };
export type WorkOrder = {
  id: string;
  number: string;
  title: string;
  clientId: string;
  clientName: string;
  serviceId?: string;
  locationId: string;
  siteAddress: string;
  start?: string;
  end?: string;
  staff: { id: string; name: string }[];
  resources: { id: string; name: string }[];
  status: JobStatus;
  bookingId?: string;
  quoteId?: string;
  quoteNumber?: string;
  contractId?: string;
  requestId?: string;
  invoiceId?: string;
  value: Money;
  /** The code on the job sheet's QR: scanned at the site to check in (only for the job's staff and managers). */
  checkInCode?: string;
  /** The QR image for the job sheet (same visibility as the code). */
  checkInQrUrl?: string;
  /** Someone on the job is checked in right now. */
  onSite: boolean;
  checkIns: JobCheckIn[];
  forms: JobForm[];
  instructions?: string;
  history: AuditEntry[];
  /** Where the job can go next, and what (if anything) stops the viewer moving it there. */
  next: { status: JobStatus; blockedBy: string | null }[];
  version: number;
};
export type JobInput = { clientId: string; serviceId: string; instructions?: string; dispatch?: DispatchInput };
export type JobCheckInInput = { method: "qr" | "app"; code?: string; forms?: { formId: string; answers: { fieldId: string; value: string }[] }[] };
export type DispatchInput = { staffIds: string[]; resourceIds: string[]; date: string; startTime: string; durationMinutes: number };
/** A staff member or resource that would be double-booked, on leave or at another location: dispatch is refused. */
export type DispatchConflict = { who: string; message: string };
/** GET /dispatch?date=: the day's jobs, the people and vehicles free for them, and what clashes. */
export type DispatchBoard = {
  date: string;
  jobs: WorkOrder[];
  unscheduled: WorkOrder[];
  staff: { id: string; name: string; jobTitle: string; locationIds: string[]; onLeave: boolean; busy: { start: string; end: string; label: string }[] }[];
  resources: (Resource & { busy: { start: string; end: string; label: string }[] })[];
};

export type ServiceRequest = {
  id: string;
  number: string;
  clientId: string;
  clientName: string;
  serviceId?: string;
  serviceName: string;
  locationId: string;
  preferredDate?: string;
  preferredTime: "morning" | "afternoon" | "any";
  details: string;
  source: "portal" | "staff" | "inquiry";
  status: "new" | "quoted" | "scheduled" | "declined";
  createdAt: string;
  by: string;
  quoteId?: string;
  jobId?: string;
  declineReason?: string;
  version: number;
};
export type ServiceRequestInput = { clientId?: string; serviceId: string; preferredDate?: string; preferredTime: ServiceRequest["preferredTime"]; details: string };

export type RecurringContract = {
  id: string;
  number: string;
  clientId: string;
  clientName: string;
  serviceId: string;
  serviceName: string;
  locationId: string;
  repeat: RecurrenceRule;
  startTime: string;
  startOn: string;
  endOn?: string;
  staff?: { id: string; name: string };
  pricePerVisit: Money;
  status: "active" | "paused" | "ended";
  /** The next visits; each becomes a job two weeks ahead. */
  upcoming: { date: string; jobId?: string; jobNumber?: string }[];
  visitsDone: number;
  version: number;
};
export type ContractInput = { clientId: string; serviceId: string; repeat: RecurrenceRule; startTime: string; startOn: string; endOn?: string; staffId?: string; pricePerVisitMinor: number };

export type FormFieldKind = "text" | "long_text" | "number" | "yes_no" | "choice" | "date" | "signature";
export type FormField = { id: string; label: string; kind: FormFieldKind; required: boolean; options?: string[]; help?: string };
export type DigitalForm = {
  id: string;
  name: string;
  description?: string;
  /** job: filled any time before the job is completed. check_in: filled when someone checks in at the site. */
  attachTo: "job" | "check_in";
  /** Who fills it in: the team, or the customer in their portal. */
  audience: "staff" | "customer";
  fields: FormField[];
  active: boolean;
  serviceIds: string[];
  responses: number;
  version: number;
};
export type FormInput = { name: string; description?: string; attachTo: DigitalForm["attachTo"]; audience: DigitalForm["audience"]; fields: Omit<FormField, "id">[]; serviceIds: string[]; active: boolean };

// Money (module 8). Amounts are integer minor units with a currency code.

export type LineItem = { id: string; description: string; serviceId?: string; quantity: number; unit: Money; taxRateBps: number; amount: Money };
export type LineInput = { description: string; serviceId?: string; quantity: number; unitMinor: number; taxRateBps: number };
export type Totals = { subtotal: Money; tax: Money; total: Money };

export type QuoteStatus = "draft" | "sent" | "accepted" | "declined" | "expired" | "invoiced";
export type Quote = {
  id: string;
  number: string;
  title: string;
  clientId: string;
  clientName: string;
  locationId: string;
  issuedOn: string;
  validUntil: string;
  lines: LineItem[];
  totals: Totals;
  status: QuoteStatus;
  note?: string;
  requestId?: string;
  /** Set when an accepted quote is scheduled (a booking and a job). */
  bookingId?: string;
  jobId?: string;
  jobNumber?: string;
  invoiceId?: string;
  invoiceNumber?: string;
  decision?: { by: string; on: string; note?: string };
  history: AuditEntry[];
  version: number;
};
export type QuoteInput = { clientId: string; title: string; validUntil: string; lines: LineInput[]; note?: string; requestId?: string };

export type PaymentMethod = "bank_transfer" | "card" | "cash" | "cheque";
export type InvoicePayment = { id: string; on: string; amount: Money; method: PaymentMethod; reference?: string; by: string };
export type PaymentInput = { amountMinor: number; on: string; method: PaymentMethod; reference?: string };

export type ClientInvoice = {
  id: string;
  number: string;
  clientId: string;
  clientName: string;
  locationId: string;
  issuedOn: string;
  dueOn: string;
  /** The total (with tax). */
  amount: Money;
  lines: LineItem[];
  totals: Totals;
  paid: Money;
  balance: Money;
  payments: InvoicePayment[];
  /** overdue: sent or partly paid, past the due date, with money still owed. */
  status: "draft" | "sent" | "partially_paid" | "paid" | "overdue" | "void";
  quoteId?: string;
  quoteNumber?: string;
  jobId?: string;
  jobNumber?: string;
  history: AuditEntry[];
  version: number;
};
export type InvoiceInput = { clientId: string; dueOn: string; lines: LineInput[]; jobId?: string };

export type ExpenseCategory = "supplies" | "fuel" | "equipment" | "subcontractor" | "travel" | "other";
export type Expense = {
  id: string;
  on: string;
  category: ExpenseCategory;
  vendor: string;
  description?: string;
  amount: Money;
  tax: Money;
  locationId: string;
  jobId?: string;
  receipt?: { name: string; url: string };
  by: { id: string; name: string };
  status: "submitted" | "approved" | "rejected";
  decision?: { by: string; on: string; note?: string };
  version: number;
};
export type ExpenseInput = { on: string; category: ExpenseCategory; vendor: string; description?: string; amountMinor: number; taxMinor: number; locationId: string; jobId?: string; receipt?: { uploadId: string; name: string } };

/** Pay for one person for one week, from their approved timesheet. */
export type PayLine = {
  memberId: string;
  memberName: string;
  jobTitle: string;
  hourlyRate: Money;
  regularMinutes: number;
  overtimeMinutes: number;
  regularPay: Money;
  overtimePay: Money;
  gross: Money;
};
/** GET /pay?week=: built from approved timesheets with each person's rate and the overtime rules. */
export type PayRun = {
  weekStart: string;
  weekEnd: string;
  rules: { overtimeAfterHours: number; overtimeMultiplier: number };
  lines: PayLine[];
  /** People with hours that week whose timesheet isn't approved yet: not paid until it is. */
  waiting: { memberId: string; memberName: string; status: Timesheet["status"] }[];
  totals: { regularMinutes: number; overtimeMinutes: number; gross: Money };
  status: "draft" | "finalised";
  finalised?: { by: string; at: string };
};

/** GET /portal: everything the Customer Portal user's own client has, nothing else. */
export type CustomerPortal = {
  client: BusinessClient;
  jobs: WorkOrder[];
  bookings: BusinessBooking[];
  quotes: Quote[];
  invoices: ClientInvoice[];
  requests: ServiceRequest[];
  services: ServiceItem[];
  /** Forms on their jobs waiting for them. */
  formsToFill: { jobId: string; jobNumber: string; form: JobForm }[];
};

// ---- Batch 4: inventory and purchasing, documents and compliance, analytics, AI, recognition, directory ----------

export type Supplier = { id: string; name: string; contact?: string; email?: string; phone?: string; categories: string[]; leadDays: number; active: boolean; openOrders: number; version: number };
export type SupplierInput = { name: string; contact?: string; email?: string; phone?: string; categories: string[]; leadDays: number };
export type InventoryItem = {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  locationId: string;
  onHand: number;
  reorderLevel: number;
  reorderQty: number;
  unitCost: Money;
  value: Money;
  supplierId?: string;
  supplierName?: string;
  /** At or below the reorder level. */
  low: boolean;
  /** Quantity already on an open purchase request (pending, approved or ordered). */
  onOrder: number;
  lastCountedOn?: string;
  active: boolean;
  version: number;
};
export type InventoryItemInput = { name: string; sku: string; category: string; unit: string; locationId: string; reorderLevel: number; reorderQty: number; unitCostMinor: number; supplierId?: string; onHand?: number };
export type StockMovementKind = "received" | "used" | "adjusted" | "count" | "opening";
export type StockMovement = { id: string; itemId: string; itemName: string; unit: string; locationId: string; kind: StockMovementKind; quantity: number; balance: number; at: string; by: string; note?: string; purchaseNumber?: string };
export type StockMoveInput = { kind: "received" | "used" | "adjusted"; quantity: number; note?: string };
export type StockCountInput = { locationId: string; counts: { itemId: string; counted: number }[]; note?: string };
export type PurchaseStatus = "pending" | "approved" | "rejected" | "ordered" | "received" | "cancelled";
export type PurchaseLine = { itemId: string; itemName: string; unit: string; quantity: number; unitCost: Money; total: Money };
export type PurchaseRequest = {
  id: string;
  number: string;
  supplierId: string;
  supplierName: string;
  locationId: string;
  lines: PurchaseLine[];
  total: Money;
  status: PurchaseStatus;
  requestedBy: { id: string; name: string };
  requestedOn: string;
  neededBy?: string;
  note?: string;
  decision?: { by: string; on: string; note?: string };
  /** Allowed next steps for the viewer, each with the reason it is blocked (data-driven). */
  next: { action: "approve" | "reject" | "order" | "receive" | "cancel"; blockedBy: string | null }[];
  history: AuditEntry[];
  version: number;
};
export type PurchaseInput = { supplierId: string; locationId: string; lines: { itemId: string; quantity: number }[]; neededBy?: string; note?: string };
export type InventoryOverview = { items: InventoryItem[]; suppliers: Supplier[]; movements: StockMovement[]; purchases: PurchaseRequest[]; categories: string[] };

export type ExpiryStatus = "valid" | "expiring" | "expired" | "no_expiry";
export type DocumentKind = "contract" | "policy" | "licence" | "insurance" | "other";
export type DocumentAccess = "everyone" | "managers" | "finance" | "owners";
export type DocumentVersion = { number: number; name: string; url: string; uploadedOn: string; by: string; note?: string };
export type BusinessDocument = {
  id: string;
  title: string;
  kind: DocumentKind;
  access: DocumentAccess;
  locationId?: string;
  issuer?: string;
  reference?: string;
  expiresOn?: string;
  reminderDays: number;
  status: ExpiryStatus;
  daysLeft?: number;
  current: DocumentVersion;
  versions: DocumentVersion[];
  lastReminder?: string;
  history: AuditEntry[];
  version: number;
};
export type DocumentInput = { title: string; kind: DocumentKind; access: DocumentAccess; locationId?: string; issuer?: string; reference?: string; expiresOn?: string; reminderDays: number; file: { uploadId: string; name: string }; note?: string };
export type DocumentUpdateInput = { access?: DocumentAccess; expiresOn?: string; reminderDays?: number; file?: { uploadId: string; name: string }; note?: string };
export type Certification = {
  id: string;
  memberId: string;
  memberName: string;
  name: string;
  issuer?: string;
  number?: string;
  issuedOn?: string;
  expiresOn?: string;
  status: ExpiryStatus;
  daysLeft?: number;
  file?: { name: string; url: string };
  lastReminder?: string;
  version: number;
};
export type CertificationInput = { memberId: string; name: string; issuer?: string; number?: string; issuedOn?: string; expiresOn?: string; file?: { uploadId: string; name: string } };
export type ComplianceItem = { kind: "document" | "certification"; id: string; title: string; who?: string; expiresOn: string; daysLeft: number; status: ExpiryStatus; reminderDays: number; lastReminder?: string; version: number };
export type ComplianceOverview = {
  expired: ComplianceItem[];
  expiring: ComplianceItem[];
  counts: { documents: number; certifications: number; valid: number; expiring: number; expired: number };
  documents: BusinessDocument[];
  certifications: Certification[];
};

export type AnalyticsRange = { from: string; to: string };
export type BusinessAnalytics = {
  range: AnalyticsRange;
  location: string | null;
  attendance: {
    byWeek: { week: string; scheduledMinutes: number; workedMinutes: number; late: number }[];
    rows: { memberId: string; name: string; scheduledMinutes: number; workedMinutes: number; overtimeMinutes: number; late: number; missed: number; attendancePct: number }[];
  };
  /** null without finance.view. */
  labour: { byWeek: { week: string; cost: Money; minutes: number }[]; rows: { memberId: string; name: string; approvedMinutes: number; overtimeMinutes: number; rate: Money; cost: Money }[]; total: Money } | null;
  tasks: { byWeek: { week: string; created: number; completed: number }[]; rows: { name: string; done: number; open: number; overdue: number; onTimePct: number }[]; completionPct: number };
  /** null without finance.view. */
  profitability: { rows: { service: string; jobs: number; revenue: Money; labour: Money; expenses: Money; margin: Money; marginPct: number }[] } | null;
  /** null below Business Enterprise (consolidated_reporting) or without finance.view. */
  consolidated: { rows: { locationId: string; name: string; revenue: Money; labour: Money; expenses: Money; margin: Money; workedMinutes: number; tasksDone: number; jobs: number }[] } | null;
};

export type AiSuggestionKind = "rota" | "summary" | "tasks" | "reminder";
export type AiShiftProposal = { memberId: string; memberName: string; locationId: string; date: string; startTime: string; endTime: string };
export type AiTaskProposal = { title: string; assigneeId?: string; assigneeName?: string; locationId: string; dueOn?: string; quote: string };
export type AiReminderProposal = { memberId: string; memberName: string; text: string; dueOn: string; href?: string };
export type AiSuggestion = {
  id: string;
  kind: AiSuggestionKind;
  title: string;
  why: string;
  status: "pending" | "accepted" | "dismissed";
  createdAt: string;
  source?: { label: string; href: string };
  shift?: AiShiftProposal;
  task?: AiTaskProposal;
  reminder?: AiReminderProposal;
  result?: { label: string; href: string };
  decidedBy?: string;
  version: number;
};
export type AiSummary = { title: string; source: { label: string; href?: string }; points: string[]; decisions: string[]; actions: string[]; questions: string[]; tasks: AiSuggestion[] };
export type BusinessReminder = { id: string; text: string; dueOn: string; memberId: string; memberName: string; createdBy: string; href?: string; done: boolean; fromAi: boolean; version: number };
export type ReminderInput = { text: string; dueOn: string; memberId: string };
export type AiCenter = { suggestions: AiSuggestion[]; reminders: BusinessReminder[]; threads: { id: string; title: string }[] };

export type Recognition = { id: string; from: { id: string; name: string }; to: { id: string; name: string }[]; value: string; message: string; points: number; at: string };
export type RewardItem = { id: string; name: string; points: number };
export type Redemption = { id: string; memberId: string; memberName: string; reward: string; points: number; status: "requested" | "approved" | "declined"; at: string; decision?: { by: string; on: string }; version: number };
export type PointsEntry = { at: string; points: number; label: string };
export type RecognitionBoard = {
  values: string[];
  feed: Recognition[];
  leaderboard: { memberId: string; name: string; jobTitle: string; received: number; recognitions: number }[];
  me: { points: number; allowance: number; givenThisMonth: number; history: PointsEntry[] } | null;
  rewards: RewardItem[];
  redemptions: Redemption[];
  people: { id: string; name: string }[];
};
export type RecognitionInput = { toIds: string[]; value: string; message: string; points: number };

export type DirectoryListing = { slug: string; name: string; industry: string; summary: string; services: string[]; areas: string[]; city: string; locations: { name: string; city: string }[]; email?: string; phone?: string; website?: string; onCollabMint: boolean };
export type DirectoryResults = { results: DirectoryListing[]; services: string[]; areas: string[]; total: number };
export type ListingSettings = { listed: boolean; summary: string; areas: string[]; email?: string; phone?: string; website?: string; services: string[]; version: number };
export type ListingInput = { listed: boolean; summary: string; areas: string[]; email?: string; phone?: string; website?: string };
