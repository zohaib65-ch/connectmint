// Display labels for BusinessConnect. Statuses map to StatusBadge keys; features never pick colours.

import type { StatusKey } from "@/components/shared/display/status";
import type {
  BusinessBooking,
  BusinessFeature,
  BusinessModule,
  BusinessPermission,
  BusinessPlanKey,
  BusinessRole,
  BusinessTask,
  ClientInvoice,
  EmploymentKind,
  LeaveRequest,
  MemberDocument,
  MemberStatus,
  TrainingRecord,
} from "@/lib/api/domains/businesses/types";

export const roleLabel: Record<BusinessRole, string> = {
  owner: "Owner",
  admin: "Business admin",
  manager: "Manager",
  employee: "Employee",
  contractor: "Contractor",
  finance: "Finance officer",
  customer: "Customer Portal",
};
export const roleDescription: Record<BusinessRole, string> = {
  owner: "Everything, including the plan and billing.",
  admin: "Runs the business: settings, people, roles and every location. No billing.",
  manager: "Runs their own locations: team, leave, tasks, clients and bookings.",
  employee: "Their own shifts, tasks and jobs; sees colleagues at their locations.",
  contractor: "Only the jobs, shifts and tasks given to them.",
  finance: "Invoices, payments and reports for every location.",
  customer: "A client's contact: their own bookings and invoices only.",
};
export const ROLES: BusinessRole[] = ["owner", "admin", "manager", "finance", "employee", "contractor", "customer"];
export const ASSIGNABLE_ROLES = ROLES.filter((r) => r !== "owner") as Exclude<BusinessRole, "owner">[];
/** Roles whose permissions can be edited on Business Enterprise. */
export const EDITABLE_ROLES = ["admin", "manager", "finance", "employee", "contractor"] as const;

export const permissionGroups: { label: string; items: BusinessPermission[] }[] = [
  { label: "Business", items: ["workspace.manage", "locations.manage", "members.manage", "roles.manage", "billing.manage"] },
  { label: "Team", items: ["team.view", "team.manage", "leave.approve", "performance.manage", "schedule.view", "schedule.manage"] },
  { label: "Work", items: ["tasks.view", "tasks.manage", "clients.view", "clients.manage", "bookings.view", "bookings.manage", "messages.use"] },
  { label: "Money", items: ["finance.view", "finance.manage", "reports.view"] },
  { label: "Operations", items: ["inventory.view", "inventory.manage", "purchasing.approve", "documents.view", "documents.manage"] },
  { label: "Clients' own access", items: ["portal.use"] },
];
export const permissionLabel: Record<BusinessPermission, string> = {
  "workspace.manage": "Business settings and modules",
  "billing.manage": "Plan and billing",
  "members.manage": "Invite people and change roles",
  "roles.manage": "Change role permissions",
  "locations.manage": "Add and edit locations",
  "team.view": "See the team",
  "team.manage": "Manage profiles, onboarding, training and documents",
  "leave.approve": "Approve leave",
  "performance.manage": "Performance reviews and goals",
  "tasks.view": "See tasks",
  "tasks.manage": "Create and assign tasks",
  "clients.view": "See clients",
  "clients.manage": "Add and edit clients",
  "bookings.view": "See bookings",
  "bookings.manage": "Create and change bookings",
  "schedule.view": "See shifts",
  "schedule.manage": "Plan shifts",
  "finance.view": "See invoices and revenue",
  "finance.manage": "Record payments",
  "reports.view": "See reports",
  "messages.use": "Team messages",
  "inventory.view": "See stock and suppliers",
  "inventory.manage": "Count stock, record movements and request purchases",
  "purchasing.approve": "Approve purchase requests",
  "documents.view": "See business documents and certifications",
  "documents.manage": "Upload documents and manage certifications",
  "portal.use": "Customer Portal: own bookings and invoices",
};
export const OWNER_ONLY: BusinessPermission[] = ["billing.manage"];
export const CUSTOMER_ONLY: BusinessPermission[] = ["portal.use"];

export const planLabel: Record<BusinessPlanKey, string> = { starter: "Business Starter", team: "Business Team", pro: "Business Pro", enterprise: "Business Enterprise" };
export const PLAN_ORDER: BusinessPlanKey[] = ["starter", "team", "pro", "enterprise"];

export const featureLabel: Record<BusinessFeature, string> = {
  tasks: "Tasks",
  clients: "Clients",
  bookings: "Bookings",
  messaging: "Team messaging",
  scheduling: "Scheduling and shifts",
  timesheets: "Timesheets",
  invoicing: "Invoicing",
  reports: "Reports",
  inventory: "Inventory",
  automation: "Automation",
  ai: "AI assistant",
  multi_manager: "Several managers per location",
  advanced_permissions: "Custom role permissions",
  integrations: "Integrations",
  consolidated_reporting: "Consolidated reporting",
};
/** The cheapest plan that includes a feature (PlanGate copy). */
export const featurePlan: Record<BusinessFeature, BusinessPlanKey> = {
  tasks: "starter",
  clients: "starter",
  bookings: "starter",
  messaging: "starter",
  scheduling: "team",
  timesheets: "team",
  invoicing: "team",
  reports: "team",
  inventory: "pro",
  automation: "pro",
  ai: "pro",
  multi_manager: "pro",
  advanced_permissions: "enterprise",
  integrations: "enterprise",
  consolidated_reporting: "enterprise",
};

export const moduleInfo: Record<BusinessModule, { title: string; description: string }> = {
  tasks: { title: "Tasks", description: "Jobs and to-dos for each location, assigned to your team." },
  clients: { title: "Clients", description: "Your client list, with contacts and history." },
  bookings: { title: "Bookings", description: "Appointments and jobs with clients, by day and location." },
  messaging: { title: "Team messaging", description: "A channel per location and direct messages." },
  scheduling: { title: "Scheduling", description: "Shifts: who works where and when, and who is on duty now." },
  timesheets: { title: "Timesheets", description: "Hours worked from shifts, for approval and payroll." },
  invoicing: { title: "Invoicing", description: "Invoices to clients, payment status and revenue." },
  reports: { title: "Reports", description: "Revenue, bookings and team charts with CSV export." },
  inventory: { title: "Inventory", description: "Stock and supplies per location, with low-stock alerts." },
  automation: { title: "Automation", description: "Reminders and follow-ups that run on their own." },
  ai: { title: "AI assistant", description: "Suggestions for rotas, quotes and replies. A person always confirms." },
};
export const MODULES: BusinessModule[] = ["tasks", "clients", "bookings", "messaging", "scheduling", "timesheets", "invoicing", "reports", "inventory", "automation", "ai"];
/** Modules whose screens are in this release; the others switch on now and open in a later release. */
export const MODULES_WITH_SCREENS: BusinessModule[] = [...MODULES];

export const memberStatusBadge: Record<MemberStatus, { status: StatusKey; label: string }> = {
  active: { status: "active", label: "Active" },
  on_leave: { status: "on_leave", label: "On leave" },
  invited: { status: "invited", label: "Invited" },
  ended: { status: "ended", label: "Left" },
};
export const employmentLabel: Record<EmploymentKind, string> = { full_time: "Full time", part_time: "Part time", contract: "Contract", client: "Client" };
export const leaveKindLabel: Record<LeaveRequest["kind"], string> = { annual: "Annual leave", sick: "Sick leave", unpaid: "Unpaid leave", other: "Other" };
export const leaveBadge: Record<LeaveRequest["status"], { status: StatusKey; label: string }> = {
  pending: { status: "pending", label: "Waiting for approval" },
  approved: { status: "approved", label: "Approved" },
  declined: { status: "declined", label: "Declined" },
  cancelled: { status: "cancelled", label: "Cancelled" },
};
export const trainingBadge: Record<TrainingRecord["status"], { status: StatusKey; label: string }> = {
  assigned: { status: "not_started", label: "Not started" },
  in_progress: { status: "in_progress", label: "In progress" },
  completed: { status: "completed", label: "Completed" },
  overdue: { status: "overdue", label: "Overdue" },
};
export const docKindLabel: Record<MemberDocument["kind"], string> = { contract: "Contract", id: "ID or visa", certificate: "Certificate", policy: "Signed policy", other: "Other" };
export const taskBadge: Record<BusinessTask["status"], { status: StatusKey; label: string }> = {
  open: { status: "open", label: "To do" },
  in_progress: { status: "in_progress", label: "In progress" },
  review: { status: "pending", label: "Waiting for approval" },
  done: { status: "done", label: "Done" },
};
/** Board columns, in order (data-driven: the Kanban board and the list's status filter both read this). */
export const BOARD_COLUMNS: { status: BusinessTask["status"]; title: string; hint: string }[] = [
  { status: "open", title: "To do", hint: "Not started" },
  { status: "in_progress", title: "In progress", hint: "Being worked on" },
  { status: "review", title: "Waiting for approval", hint: "Finished, needs a manager's OK" },
  { status: "done", title: "Done", hint: "Approved or finished" },
];
export const projectBadge = {
  active: { status: "active", label: "Active" },
  on_hold: { status: "inactive", label: "On hold" },
  done: { status: "completed", label: "Finished" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;
export const timesheetBadge = {
  open: { status: "open", label: "Not sent" },
  submitted: { status: "pending", label: "Waiting for approval" },
  approved: { status: "approved", label: "Approved" },
  rejected: { status: "declined", label: "Sent back" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;
export const swapBadge = {
  pending: { status: "pending", label: "Waiting for approval" },
  approved: { status: "approved", label: "Approved" },
  declined: { status: "declined", label: "Declined" },
  cancelled: { status: "cancelled", label: "Cancelled" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;
export const changeLabel = {
  shift_added: "Shift added",
  shift_changed: "Shift changed",
  shift_removed: "Shift removed",
  swap_approved: "Swap approved",
  swap_declined: "Swap declined",
  timesheet_approved: "Timesheet approved",
  timesheet_returned: "Timesheet sent back",
  blocked: "Blocked by a rule",
} as const;
export const threadKindLabel = { location: "Location team", group: "Group", channel: "Channel", direct: "Direct message" } as const;
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export function repeatLabel(r: { every: "day" | "week" | "month"; weekdays?: number[]; dayOfMonth?: number }) {
  if (r.every === "day") return "Every day";
  if (r.every === "month") return `Monthly on day ${r.dayOfMonth ?? 1}`;
  const d = r.weekdays ?? [];
  if (d.length === 5 && [1, 2, 3, 4, 5].every((x) => d.includes(x))) return "Every weekday";
  return `Every ${d.map((x) => WEEKDAYS[x]!.slice(0, 3)).join(", ")}`;
}
/** Minutes as "7 h 30 min". */
export const hoursLabel = (m: number) => `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
export const priorityLabel: Record<BusinessTask["priority"], string> = { low: "Low", normal: "Normal", high: "High" };
export const bookingBadge: Record<BusinessBooking["status"], { status: StatusKey; label: string }> = {
  requested: { status: "requested", label: "Requested" },
  confirmed: { status: "confirmed", label: "Confirmed" },
  completed: { status: "completed", label: "Done" },
  cancelled: { status: "cancelled", label: "Cancelled" },
};
export const invoiceBadge: Record<ClientInvoice["status"], { status: StatusKey; label: string }> = {
  draft: { status: "draft", label: "Draft" },
  sent: { status: "sent", label: "Sent" },
  partially_paid: { status: "partially_paid", label: "Partly paid" },
  paid: { status: "paid", label: "Paid" },
  overdue: { status: "overdue", label: "Overdue" },
  void: { status: "cancelled", label: "Void" },
};
export const clientBadge = {
  active: { status: "active", label: "Active" },
  lead: { status: "pending", label: "Lead" },
  inactive: { status: "inactive", label: "Inactive" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;

export const INDUSTRIES = ["Cleaning services", "Health clinic", "Beauty and wellness", "Food and hospitality", "Retail shop", "Trades and repairs", "Fitness studio", "Professional services", "Other"];
export const TIME_ZONES = ["Asia/Dubai", "Europe/London", "Europe/Budapest", "Africa/Accra", "America/New_York", "America/Los_Angeles", "Asia/Singapore", "Australia/Sydney", "UTC"];
export const CURRENCIES = ["AED", "USD", "EUR", "GBP", "GHS", "SGD", "AUD"];

export const ONBOARDING_STEPS = [
  { id: "business", label: "Business" },
  { id: "team", label: "Team" },
  { id: "modules", label: "Modules" },
  { id: "finish", label: "Finish" },
];
export type BusinessOnboardingStep = "business" | "team" | "modules" | "finish";

export const can = (b: { viewer: { permissions: string[] } }, p: BusinessPermission) => b.viewer.permissions.includes(p);
export const hasFeature = (b: { features: string[] }, f: BusinessFeature) => b.features.includes(f);
/** In the plan and switched on. */
export const moduleOn = (b: { features: string[]; modules: string[] }, m: BusinessModule) => b.features.includes(m) && b.modules.includes(m);

/** Decimal text ("12.50") to minor units; null when it isn't a non-negative amount. */
export function toMinor(text: string): number | null {
  const t = text.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}

/** Any of these marks a staff role (everyone except the customer portal). Used to gate staff-only pages. */
export const STAFF_ANY: BusinessPermission[] = ["team.view", "tasks.view", "bookings.view", "clients.view", "messages.use", "finance.view", "schedule.view"];

// ---- Batch 3: customers, services and money ---------------------------------------------------------------------------

export const quoteBadge = {
  draft: { status: "draft", label: "Draft" },
  sent: { status: "sent", label: "Sent" },
  accepted: { status: "accepted", label: "Accepted" },
  declined: { status: "declined", label: "Declined" },
  expired: { status: "expired", label: "Expired" },
  invoiced: { status: "completed", label: "Invoiced" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;
/** The work-order steps in order (the job page's progress line and the board's columns read this). */
export const JOB_STEPS = [
  { status: "requested", label: "Requested", hint: "Waiting for a date" },
  { status: "scheduled", label: "Scheduled", hint: "Has a date, nobody assigned" },
  { status: "dispatched", label: "Dispatched", hint: "People and vans assigned" },
  { status: "in_progress", label: "In progress", hint: "Checked in at the site" },
  { status: "completed", label: "Completed", hint: "Waiting for a manager to verify" },
  { status: "verified", label: "Verified", hint: "Checked and closed" },
] as const;
export const jobBadge = {
  requested: { status: "requested", label: "Requested" },
  scheduled: { status: "scheduled", label: "Scheduled" },
  dispatched: { status: "assigned", label: "Dispatched" },
  in_progress: { status: "in_progress", label: "In progress" },
  completed: { status: "awaiting_verification", label: "Completed" },
  verified: { status: "verified", label: "Verified" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;
/** Button text for moving a job to a status. */
export const jobAction = { requested: "Unschedule", scheduled: "Mark as scheduled", dispatched: "Mark as dispatched", in_progress: "Start work", completed: "Mark as completed", verified: "Verify work" } as const;
export const requestBadge = {
  new: { status: "open", label: "New" },
  quoted: { status: "sent", label: "Quoted" },
  scheduled: { status: "scheduled", label: "Scheduled" },
  declined: { status: "declined", label: "Declined" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;
export const inquiryBadge = {
  new: { status: "open", label: "New" },
  contacted: { status: "in_progress", label: "Contacted" },
  won: { status: "accepted", label: "Won" },
  lost: { status: "closed", label: "Lost" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;
export const channelLabel = { web: "Website", phone: "Phone", email: "Email", walk_in: "Walk-in", portal: "Customer Portal" } as const;
export const appointmentBadge = {
  scheduled: { status: "scheduled", label: "Scheduled" },
  done: { status: "done", label: "Done" },
  cancelled: { status: "cancelled", label: "Cancelled" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;
export const appointmentKindLabel = { consultation: "Consultation", site_survey: "Site survey", review: "Service review", other: "Other" } as const;
export const contractBadge = {
  active: { status: "active", label: "Active" },
  paused: { status: "inactive", label: "Paused" },
  ended: { status: "ended", label: "Ended" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;
export const expenseBadge = {
  submitted: { status: "pending", label: "Waiting for approval" },
  approved: { status: "approved", label: "Approved" },
  rejected: { status: "rejected", label: "Sent back" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;
export const expenseCategoryLabel = { supplies: "Supplies", fuel: "Fuel", equipment: "Equipment", subcontractor: "Subcontractor", travel: "Travel", other: "Other" } as const;
export const paymentMethodLabel = { bank_transfer: "Bank transfer", card: "Card", cash: "Cash", cheque: "Cheque" } as const;
export const fieldKindLabel = { text: "Short answer", long_text: "Long answer", number: "Number", yes_no: "Yes or no", choice: "Choose one", date: "Date", signature: "Typed signature" } as const;
export const activityKindLabel = { booking: "Booking", job: "Job", quote: "Quote", invoice: "Invoice", payment: "Payment", note: "Note", appointment: "Appointment", inquiry: "Inquiry", request: "Service request" } as const;
export const preferredTimeLabel = { morning: "Morning", afternoon: "Afternoon", any: "Any time" } as const;
/** Basis points as a percentage: 500 → "5%". */
export const bpsLabel = (bps: number) => `${(bps / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;
/** "5" or "5.5" (percent text) to basis points; null when it isn't 0–50. */
export function toBps(text: string): number | null {
  const t = text.trim().replace(/%$/, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Math.round(Number(t) * 100);
  return n <= 5000 ? n : null;
}
/** Minor units as editable text: 12345 → "123.45". */
export const fromMinor = (n: number) => (n / 100).toFixed(2);
/** Line totals the same way the API works them out (each line's tax rounded on its own). */
export function lineTotals(lines: { quantity: number; unitMinor: number; taxRateBps: number }[]) {
  const subtotal = lines.reduce((n, l) => n + Math.round(l.quantity * l.unitMinor), 0);
  const tax = lines.reduce((n, l) => n + Math.round((Math.round(l.quantity * l.unitMinor) * l.taxRateBps) / 10_000), 0);
  return { subtotal, tax, total: subtotal + tax };
}

// ---- Batch 4 ----
export const purchaseBadge = {
  pending: { status: "pending", label: "Waiting for approval" },
  approved: { status: "approved", label: "Approved" },
  rejected: { status: "rejected", label: "Rejected" },
  ordered: { status: "sent", label: "Ordered" },
  received: { status: "completed", label: "Received" },
  cancelled: { status: "cancelled", label: "Cancelled" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;
export const purchaseActionLabel = { approve: "Approve", reject: "Reject", order: "Mark ordered", receive: "Receive into stock", cancel: "Cancel request" } as const;
export const movementLabel = { received: "Received", used: "Used", adjusted: "Correction", count: "Stock count", opening: "Opening balance" } as const;
export const expiryBadge = {
  valid: { status: "active", label: "Valid" },
  expiring: { status: "late", label: "Expiring soon" },
  expired: { status: "expired", label: "Expired" },
  no_expiry: { status: "active", label: "No expiry" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;
export const bizDocKindLabel = { contract: "Contract", policy: "Policy", licence: "Licence", insurance: "Insurance", other: "Other" } as const;
export const docAccessLabel = { everyone: "Everyone on the team", managers: "Owners, admins and managers", finance: "Owners, admins and finance", owners: "Owners and admins" } as const;
export const suggestionKindLabel = { rota: "Rota", summary: "Summary", tasks: "Task", reminder: "Reminder" } as const;
export const redemptionBadge = {
  requested: { status: "pending", label: "Waiting for approval" },
  approved: { status: "approved", label: "Approved" },
  declined: { status: "declined", label: "Declined" },
} as const satisfies Record<string, { status: StatusKey; label: string }>;
/** "5 days left", "today", "12 days ago". */
export const daysLeftLabel = (n: number) => (n === 0 ? "today" : n > 0 ? `in ${n} day${n === 1 ? "" : "s"}` : `${-n} day${n === -1 ? "" : "s"} ago`);
