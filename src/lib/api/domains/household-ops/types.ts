// Full HomeConnect household operations (M3 Batch 3): payroll, household budgets and spending, maintenance and
// vendors, rewards and bonuses, and the Household Assistant (docs/api-contract.md § Household operations). Standalone
// households only. Staff, timesheets, tasks, groceries and recognition stay in the HomeConnect records.

import type { Money } from "../../types";

export type Ref = { id: string; name: string };

// ---- Payroll ------------------------------------------------------------------------------------------------------

export type PayBasis = "salary" | "hourly";
export type PayCadence = "weekly" | "biweekly" | "monthly";
export type SalaryRecord = {
  staff: Ref;
  basis: PayBasis;
  /** Per month (salary, monthly cadence), per week (salary, weekly or biweekly cadence) or per hour (hourly). */
  rate: Money;
  period: PayCadence;
  overtimeMultiplier: number;
  standardHoursPerWeek: number;
  effectiveFrom: string;
  version: number;
};
export type SalaryInput = { basis: PayBasis; rateMinor: number; period: PayCadence; overtimeMultiplier: number; standardHoursPerWeek: number; effectiveFrom: string };

export type PayAdjustmentKind = "bonus" | "deduction" | "advance";
export type PayAdjustment = { id: string; kind: PayAdjustmentKind; label: string; amount: Money; source: "manual" | "reward"; bonusId?: string };
export type PaymentMethod = "bank_transfer" | "cash" | "mobile_money" | "cheque";
export type PaymentStatus = "unpaid" | "paid" | "failed";
export type Payment = { status: PaymentStatus; paidOn?: string; method?: PaymentMethod; reference?: string; receipt?: { name: string; url: string }; recordedBy?: string };

export type PayLine = {
  staff: Ref;
  basis: PayBasis;
  hoursWorked: number;
  overtimeHours: number;
  base: Money;
  overtime: Money;
  bonuses: Money;
  deductions: Money;
  advances: Money;
  gross: Money;
  net: Money;
  adjustments: PayAdjustment[];
  payment: Payment;
  /** Why the base is what it is, in a sentence ("Monthly salary", "84 h × $38.00"). */
  basisNote: string;
};
export type PayPeriodStatus = "draft" | "approved" | "paid";
export type PayPeriodSummary = { id: string; label: string; from: string; to: string; status: PayPeriodStatus; staffCount: number; gross: Money; net: Money; paidCount: number };
export type PayPeriod = PayPeriodSummary & { lines: PayLine[]; approvedBy?: string; approvedOn?: string; version: number };
export type PayHistoryRow = {
  periodId: string;
  period: string;
  from: string;
  to: string;
  staff: Ref;
  gross: Money;
  bonuses: Money;
  deductions: Money;
  advances: Money;
  net: Money;
  status: PaymentStatus;
  paidOn?: string;
  method?: PaymentMethod;
};
export type PayrollOverview = { salaries: SalaryRecord[]; withoutSalary: Ref[]; periods: PayPeriodSummary[]; history: PayHistoryRow[] };
export type PaymentInput = { status: "paid" | "failed"; paidOn: string; method: PaymentMethod; reference?: string; receipt?: { uploadId: string; name: string } };

// ---- Budgets and spending -----------------------------------------------------------------------------------------

export type BudgetCategory = "groceries" | "staff" | "maintenance" | "utilities" | "other";
export type HouseholdBudgetReport = {
  month: string;
  categories: { category: BudgetCategory; budget: Money; actual: Money }[];
  history: { month: string; budget: Money; actual: Money }[];
};
export type SpendSource = "groceries" | "payroll" | "maintenance" | "manual";
export type SpendEntry = { id: string; date: string; category: BudgetCategory; property?: Ref; description: string; amount: Money; source: SpendSource };
export type SpendingReport = {
  from: string;
  to: string;
  entries: SpendEntry[];
  byCategory: { category: BudgetCategory; amount: Money }[];
  byProperty: { property: Ref | null; amount: Money }[];
  byMonth: { month: string; amount: Money }[];
  total: Money;
};
export type ExpenseInput = { date: string; category: "utilities" | "other"; propertyId?: string; description: string; amountMinor: number };

// ---- Maintenance and vendors --------------------------------------------------------------------------------------

export type VendorService = "hvac" | "plumbing" | "electrical" | "cleaning" | "garden" | "pool" | "pest" | "appliance" | "general" | "other";
export type Vendor = { id: string; name: string; serviceType: VendorService; contactName?: string; phone?: string; email?: string; notes?: string; jobCount: number; lastJobOn?: string; archived: boolean; version: number };
export type VendorInput = { name: string; serviceType: VendorService; contactName?: string; phone?: string; email?: string; notes?: string };
export type MaintenanceAssignee = { kind: "vendor" | "staff"; id: string; name: string };
export type MaintenanceState = "overdue" | "due_soon" | "scheduled" | "paused";
export type MaintenanceSchedule = {
  id: string;
  title: string;
  property: Ref;
  every: number;
  unit: "week" | "month" | "year";
  nextDue: string;
  remindDaysBefore: number;
  assignee?: MaintenanceAssignee;
  estimatedCost?: Money;
  notes?: string;
  active: boolean;
  state: MaintenanceState;
  lastDoneOn?: string;
  version: number;
};
export type ScheduleInput = { title: string; propertyId: string; every: number; unit: "week" | "month" | "year"; nextDue: string; remindDaysBefore: number; assignee?: { kind: "vendor" | "staff"; id: string }; estimatedMinor?: number; notes?: string };
export type MaintenanceJob = { id: string; title: string; property: Ref; scheduleId?: string; date: string; assignee?: MaintenanceAssignee; cost?: Money; notes?: string; recordedBy: string };
export type JobInput = { title: string; propertyId: string; date: string; assignee?: { kind: "vendor" | "staff"; id: string }; costMinor?: number; notes?: string };
export type CompleteInput = { date: string; assignee?: { kind: "vendor" | "staff"; id: string }; costMinor?: number; notes?: string };
export type MaintenanceOverview = { schedules: MaintenanceSchedule[]; jobs: MaintenanceJob[]; vendors: Vendor[]; staff: Ref[]; properties: Ref[] };

// ---- Rewards and bonuses ------------------------------------------------------------------------------------------

export type RewardRuleKind = "perfect_attendance" | "tasks_completed" | "custom";
export type RewardRule = { id: string; name: string; kind: RewardRuleKind; threshold?: number; periodDays: number; points: number; bonus?: Money; active: boolean; version: number };
export type RewardRuleInput = { name: string; kind: RewardRuleKind; threshold?: number; periodDays: number; points: number; bonusMinor?: number; active: boolean };
/** Someone who meets a rule now and hasn't been awarded it in that window. The manager decides; nothing is automatic. */
export type RewardCandidate = { rule: Ref; staff: Ref; reason: string; points: number; bonus?: Money };
export type Award = { id: string; staff: Ref; rule?: Ref; points: number; note?: string; at: string; by: string; bonusId?: string };
export type BonusStatus = "pending" | "approved" | "declined";
export type Bonus = {
  id: string;
  staff: Ref;
  amount: Money;
  reason: string;
  rule?: Ref;
  status: BonusStatus;
  requestedBy: string;
  requestedOn: string;
  decidedBy?: string;
  decidedOn?: string;
  declineReason?: string;
  /** Approved bonuses join the open pay period (or the next one). */
  payPeriod?: Ref;
  version: number;
};
export type RewardsOverview = { rules: RewardRule[]; candidates: RewardCandidate[]; bonuses: Bonus[]; points: { staff: Ref; points: number; awards: number }[]; awards: Award[]; staff: Ref[]; canApprove: boolean };

// ---- Household Assistant ------------------------------------------------------------------------------------------

export type AssistantProposal = {
  id: string;
  kind: "checklist" | "reminder" | "shopping";
  title: string;
  detail: string;
  items: string[];
  /** Reminders: the day. Checklists: who it's for. */
  date?: string;
  assignee?: Ref;
};
export type AssistantReply = {
  id: string;
  prompt: string;
  text: string;
  proposals: AssistantProposal[];
  /** Set when the request needs a person's own authorization (hiring, changing staff schedules): nothing is proposed. */
  refusal?: { reason: string; href: string; label: string };
};
export type AssistantReminder = { id: string; title: string; date: string; by: string; done: boolean; version: number };
export type AssistantContext = {
  suggestions: string[];
  reminders: AssistantReminder[];
  basedOn: { tasksToday: number; staffOnDuty: number; lowItems: number; maintenanceDue: number };
};
