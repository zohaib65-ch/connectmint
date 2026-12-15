// Household operations contract (M3 Batch 3; docs/api-contract.md § Household operations). Same rules as the
// households domain: 404 to non-members, 403 when the family role lacks the permission, 423 plan_locked when the plan
// lacks the feature (payroll: hc.payroll; assistant: hc.ai) or the household is still on Lite. `key` is the
// Idempotency-Key; `version` the record's version (If-Match, 412 when stale).
import type { Session } from "../../contract";
import type {
  AssistantContext,
  AssistantProposal,
  AssistantReminder,
  AssistantReply,
  BudgetCategory,
  CompleteInput,
  ExpenseInput,
  HouseholdBudgetReport,
  JobInput,
  MaintenanceOverview,
  PaymentInput,
  PayAdjustmentKind,
  PayPeriod,
  PayrollOverview,
  RewardRule,
  RewardRuleInput,
  RewardsOverview,
  SalaryInput,
  SalaryRecord,
  ScheduleInput,
  SpendEntry,
  SpendingReport,
  Vendor,
  VendorInput,
  Bonus,
  Award,
  MaintenanceSchedule,
  MaintenanceJob,
} from "./types";

export interface HouseholdOpsApi {
  // ---- Payroll (payroll.view + hc.payroll) ----
  // GET /households/{id}/payroll · GET /payroll/periods/{periodId}
  payrollOverview(session: Session, householdId: string): Promise<PayrollOverview>;
  payPeriod(session: Session, householdId: string, periodId: string): Promise<PayPeriod>;
  // PUT /households/{id}/payroll/salaries/{staffId} (version 0 creates)
  saveSalary(session: Session, householdId: string, staffId: string, input: SalaryInput, version: number): Promise<SalaryRecord>;
  // POST /payroll/periods { from, to } (409 period_overlap, 409 open_period)
  createPayPeriod(session: Session, householdId: string, input: { from: string; to: string }, key: string): Promise<PayPeriod>;
  // POST /payroll/periods/{periodId}/lines/{staffId}/adjustments · DELETE /adjustments/{adjustmentId} (draft only)
  addPayAdjustment(session: Session, householdId: string, periodId: string, staffId: string, input: { kind: PayAdjustmentKind; label: string; amountMinor: number }, key: string): Promise<PayPeriod>;
  removePayAdjustment(session: Session, householdId: string, periodId: string, staffId: string, adjustmentId: string, version: number): Promise<PayPeriod>;
  // POST /payroll/periods/{periodId}/approve (freezes the figures) · POST /lines/{staffId}/payment
  approvePayPeriod(session: Session, householdId: string, periodId: string, version: number): Promise<PayPeriod>;
  recordPayment(session: Session, householdId: string, periodId: string, staffId: string, input: PaymentInput, version: number): Promise<PayPeriod>;

  // ---- Budgets and spending (budgets.view) ----
  // GET /households/{id}/budgets?month= · PUT /budgets/{category}
  householdBudgets(session: Session, householdId: string, month: string): Promise<HouseholdBudgetReport>;
  setHouseholdBudget(session: Session, householdId: string, category: BudgetCategory, amountMinor: number): Promise<HouseholdBudgetReport>;
  // GET /households/{id}/spending?from=&to= · POST /spending (utilities and other bills)
  spendingReport(session: Session, householdId: string, range: { from: string; to: string }): Promise<SpendingReport>;
  addHouseholdExpense(session: Session, householdId: string, input: ExpenseInput, key: string): Promise<SpendEntry>;

  // ---- Maintenance and vendors (members read; properties.manage writes) ----
  // GET /households/{id}/maintenance
  maintenanceOverview(session: Session, householdId: string): Promise<MaintenanceOverview>;
  // POST /maintenance/schedules · PATCH /schedules/{id} · POST /schedules/{id}/complete · POST /maintenance/jobs
  saveMaintenanceSchedule(session: Session, householdId: string, scheduleId: string | null, input: ScheduleInput, version: number | null, key: string): Promise<MaintenanceSchedule>;
  setMaintenanceScheduleActive(session: Session, householdId: string, scheduleId: string, active: boolean, version: number): Promise<MaintenanceSchedule>;
  completeMaintenance(session: Session, householdId: string, scheduleId: string, input: CompleteInput, key: string): Promise<{ schedule: MaintenanceSchedule; job: MaintenanceJob }>;
  logMaintenanceJob(session: Session, householdId: string, input: JobInput, key: string): Promise<MaintenanceJob>;
  // POST /households/{id}/vendors · PATCH /vendors/{id} · PATCH /vendors/{id} { archived }
  saveVendor(session: Session, householdId: string, vendorId: string | null, input: VendorInput, version: number | null, key: string): Promise<Vendor>;
  setVendorArchived(session: Session, householdId: string, vendorId: string, archived: boolean, version: number): Promise<Vendor>;

  // ---- Rewards and bonuses (staff.manage; deciding a bonus also needs payroll.view) ----
  // GET /households/{id}/rewards · POST /rewards/rules · PATCH /rewards/rules/{id}
  rewardsOverview(session: Session, householdId: string): Promise<RewardsOverview>;
  saveRewardRule(session: Session, householdId: string, ruleId: string | null, input: RewardRuleInput, version: number | null, key: string): Promise<RewardRule>;
  // POST /rewards/awards { ruleId, staffId, note } (a rule with a bonus also requests that bonus, pending approval)
  giveAward(session: Session, householdId: string, input: { ruleId: string; staffId: string; note?: string }, key: string): Promise<{ award: Award; bonus?: Bonus }>;
  // POST /rewards/bonuses · POST /rewards/bonuses/{id}/decision (approved bonuses flow into payroll)
  requestBonus(session: Session, householdId: string, input: { staffId: string; amountMinor: number; reason: string }, key: string): Promise<Bonus>;
  decideBonus(session: Session, householdId: string, bonusId: string, decision: "approve" | "decline", reason: string | undefined, version: number): Promise<Bonus>;

  // ---- Household Assistant (hc.ai). Proposals do nothing until a person confirms each one. ----
  // GET /households/{id}/assistant · POST /assistant/ask { prompt } · POST /assistant/apply { proposal }
  householdAssistant(session: Session, householdId: string): Promise<AssistantContext>;
  askHouseholdAssistant(session: Session, householdId: string, prompt: string, key: string): Promise<AssistantReply>;
  applyAssistantProposal(session: Session, householdId: string, proposal: AssistantProposal, key: string): Promise<{ result: string; href?: string }>;
  // PATCH /assistant/reminders/{id} { done }
  setReminderDone(session: Session, householdId: string, reminderId: string, done: boolean, version: number): Promise<AssistantReminder>;
}
