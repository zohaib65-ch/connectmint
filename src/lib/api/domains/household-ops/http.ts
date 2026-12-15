import "server-only";
import { get, patch, post, put, request } from "../../http/core";
import type { HouseholdOpsApi } from "./contract";

const h = (id: string) => `/households/${encodeURIComponent(id)}`;
const e = encodeURIComponent;

export const householdOpsHttp: HouseholdOpsApi = {
  payrollOverview: (s, id) => get(s, `${h(id)}/payroll`),
  payPeriod: (s, id, periodId) => get(s, `${h(id)}/payroll/periods/${e(periodId)}`),
  saveSalary: (s, id, staffId, input, version) => put(s, `${h(id)}/payroll/salaries/${e(staffId)}`, input, String(version)),
  createPayPeriod: (s, id, input) => post(s, `${h(id)}/payroll/periods`, input),
  addPayAdjustment: (s, id, periodId, staffId, input) => post(s, `${h(id)}/payroll/periods/${e(periodId)}/lines/${e(staffId)}/adjustments`, input),
  removePayAdjustment: (s, id, periodId, staffId, adjId, version) =>
    request(s, "DELETE", `${h(id)}/payroll/periods/${e(periodId)}/lines/${e(staffId)}/adjustments/${e(adjId)}`, undefined, String(version)).then((r) => r.data as never),
  approvePayPeriod: (s, id, periodId, version) => post(s, `${h(id)}/payroll/periods/${e(periodId)}/approve`, { version }),
  recordPayment: (s, id, periodId, staffId, input, version) => post(s, `${h(id)}/payroll/periods/${e(periodId)}/lines/${e(staffId)}/payment`, { ...input, version }),
  householdBudgets: (s, id, month) => get(s, `${h(id)}/budgets?month=${e(month)}`),
  setHouseholdBudget: (s, id, category, amountMinor) => put(s, `${h(id)}/budgets/${e(category)}`, { amountMinor }),
  spendingReport: (s, id, r) => get(s, `${h(id)}/spending?from=${e(r.from)}&to=${e(r.to)}`),
  addHouseholdExpense: (s, id, input) => post(s, `${h(id)}/spending`, input),
  maintenanceOverview: (s, id) => get(s, `${h(id)}/maintenance`),
  saveMaintenanceSchedule: (s, id, scheduleId, input, version) =>
    scheduleId ? patch(s, `${h(id)}/maintenance/schedules/${e(scheduleId)}`, input, String(version)) : post(s, `${h(id)}/maintenance/schedules`, input),
  setMaintenanceScheduleActive: (s, id, scheduleId, active, version) => patch(s, `${h(id)}/maintenance/schedules/${e(scheduleId)}`, { active }, String(version)),
  completeMaintenance: (s, id, scheduleId, input) => post(s, `${h(id)}/maintenance/schedules/${e(scheduleId)}/complete`, input),
  logMaintenanceJob: (s, id, input) => post(s, `${h(id)}/maintenance/jobs`, input),
  saveVendor: (s, id, vendorId, input, version) => (vendorId ? patch(s, `${h(id)}/vendors/${e(vendorId)}`, input, String(version)) : post(s, `${h(id)}/vendors`, input)),
  setVendorArchived: (s, id, vendorId, archived, version) => patch(s, `${h(id)}/vendors/${e(vendorId)}`, { archived }, String(version)),
  rewardsOverview: (s, id) => get(s, `${h(id)}/rewards`),
  saveRewardRule: (s, id, ruleId, input, version) => (ruleId ? patch(s, `${h(id)}/rewards/rules/${e(ruleId)}`, input, String(version)) : post(s, `${h(id)}/rewards/rules`, input)),
  giveAward: (s, id, input) => post(s, `${h(id)}/rewards/awards`, input),
  requestBonus: (s, id, input) => post(s, `${h(id)}/rewards/bonuses`, input),
  decideBonus: (s, id, bonusId, decision, reason, version) => post(s, `${h(id)}/rewards/bonuses/${e(bonusId)}/decision`, { decision, reason, version }),
  householdAssistant: (s, id) => get(s, `${h(id)}/assistant`),
  askHouseholdAssistant: (s, id, prompt) => post(s, `${h(id)}/assistant/ask`, { prompt }),
  applyAssistantProposal: (s, id, proposal) => post(s, `${h(id)}/assistant/apply`, { proposal }),
  setReminderDone: (s, id, reminderId, done, version) => patch(s, `${h(id)}/assistant/reminders/${e(reminderId)}`, { done }, String(version)),
};
