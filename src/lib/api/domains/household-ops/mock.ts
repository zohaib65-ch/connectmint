// Household operations mock (M3 Batch 3): payroll, household budgets and spending, maintenance and vendors, rewards
// and bonuses, and the Household Assistant. Its own records live in the "household-ops" store; staff, timesheets,
// tasks, groceries and checklists are read from (and the assistant writes to) the shared HomeConnect store, so nothing
// is copied. Everything feeds the budgets: grocery purchases, paid pay lines, maintenance costs and bills.

import "server-only";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { defineDomainStore, delay } from "../../mock/core";
import { store } from "../../mock/store";
import { mockUploadUrl } from "../../mock/uploads";
import type { Session } from "../../contract";
import type { Money } from "../../types";
import {
  seedAssistantReminders,
  seedAwards,
  seedBonuses,
  seedCategoryBudgets,
  seedDraftPeriod,
  seedExpenses,
  seedJobs,
  seedPaidPeriod,
  seedRewardRules,
  seedSalaries,
  seedSchedules,
  seedVendors,
} from "@/demo-data/household-ops";
import { addDaysToLocalDate, localDateInZone, minutesInZone } from "@/lib/format/date";
import { hcDb, leaveOn, minutes, scheduleOn } from "../home-connect/mock-shared";
import { openDuplicate } from "../home-connect/mock-home";
import { groceryActualMinor } from "../home-connect/mock-full";
import type { StoredChecklist, StoredGrocery, StoredStaff } from "../../mock/seeds/home-connect";
import { feature, householdsDb, isLite, need, propertyList, staffList, who, type Who } from "../households/mock";
import type { HouseholdOpsApi } from "./contract";
import type {
  AssistantProposal,
  AssistantReminder,
  Award,
  Bonus,
  BudgetCategory,
  HouseholdBudgetReport,
  MaintenanceAssignee,
  MaintenanceJob,
  MaintenanceSchedule,
  PayAdjustment,
  PayAdjustmentKind,
  PayLine,
  PayPeriod,
  PayPeriodSummary,
  PaymentMethod,
  Payment,
  PayHistoryRow,
  Ref,
  RewardCandidate,
  RewardRule,
  SalaryRecord,
  SpendEntry,
  Vendor,
} from "./types";

type StoredSalary = Omit<SalaryRecord, "staff" | "rate"> & { householdId: string; staffId: string; rateMinor: number };
type StoredAdj = { id: string; staffId: string; kind: PayAdjustmentKind; label: string; minor: number; source: "manual" | "reward"; bonusId?: string };
/** Frozen figures for an approved period (stored once; drafts are worked out on every read). */
type FrozenLine = Omit<PayLine, "staff" | "payment" | "adjustments"> & { staffId: string; adjustments: PayAdjustment[] };
type StoredPeriod = {
  id: string;
  householdId: string;
  from: string;
  to: string;
  status: "draft" | "approved" | "paid";
  adjustments: StoredAdj[];
  frozen?: FrozenLine[];
  payments: Record<string, Payment>;
  approvedBy?: string;
  approvedOn?: string;
  version: number;
};
type StoredVendor = Omit<Vendor, "jobCount" | "lastJobOn"> & { householdId: string };
type StoredSchedule = Omit<MaintenanceSchedule, "property" | "assignee" | "estimatedCost" | "state" | "lastDoneOn"> & { householdId: string; propertyId: string; assignee?: { kind: "vendor" | "staff"; id: string }; estimatedMinor?: number };
type StoredJob = Omit<MaintenanceJob, "property" | "assignee" | "cost"> & { householdId: string; propertyId: string; assignee?: { kind: "vendor" | "staff"; id: string }; costMinor?: number };
type StoredExpense = { id: string; householdId: string; date: string; category: BudgetCategory; propertyId?: string; description: string; minor: number };
type StoredRule = Omit<RewardRule, "bonus"> & { householdId: string; bonusMinor?: number };
type StoredAward = Omit<Award, "staff" | "rule"> & { householdId: string; staffId: string; ruleId?: string };
type StoredBonus = Omit<Bonus, "staff" | "amount" | "rule" | "payPeriod"> & { householdId: string; staffId: string; minor: number; ruleId?: string; periodId?: string };
type StoredReminder = AssistantReminder & { householdId: string };

const CATEGORIES: BudgetCategory[] = ["groceries", "staff", "maintenance", "utilities", "other"];

const tzOf = (householdId: string) => householdsDb().households.get(householdId)?.timeZone ?? "UTC";
const todayOf = (householdId: string) => localDateInZone(new Date(), tzOf(householdId));
const monthStart = (date: string) => `${date.slice(0, 7)}-01`;
const monthEnd = (date: string) => {
  const d = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0));
  return d.toISOString().slice(0, 10);
};
const shiftMonth = (month: string, n: number) => {
  const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
const daysBetween = (a: string, b: string) => Math.round((new Date(`${b}T12:00:00Z`).getTime() - new Date(`${a}T12:00:00Z`).getTime()) / 86_400_000);
const monthLabel = (from: string, to: string) => {
  const f = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  return from === monthStart(from) && to === monthEnd(from) ? f(from, { month: "long", year: "numeric" }) : `${f(from, { day: "numeric", month: "short" })} – ${f(to, { day: "numeric", month: "short", year: "numeric" })}`;
};
const addMonths = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
};

function build() {
  const salaries = new Map<string, StoredSalary>();
  for (const s of seedSalaries) {
    const lite = hcDb().staff.get(s.staffId);
    if (!lite) continue;
    const today = todayOf(lite.householdId);
    salaries.set(s.staffId, { householdId: lite.householdId, staffId: s.staffId, basis: s.basis, rateMinor: s.rateMinor, period: s.period, overtimeMultiplier: s.overtimeMultiplier, standardHoursPerWeek: s.standardHoursPerWeek, effectiveFrom: addDaysToLocalDate(today, s.effectiveD), version: 1 });
  }
  const periods = new Map<string, StoredPeriod>();
  {
    const hid = seedPaidPeriod.householdId;
    const today = todayOf(hid);
    const from = `${shiftMonth(today.slice(0, 7), -seedPaidPeriod.monthsAgo)}-01`;
    const to = monthEnd(from);
    const currency = householdsDb().households.get(hid)!.currency;
    const m = (minor: number): Money => ({ amountMinor: minor, currency });
    const payments: Record<string, Payment> = {};
    let n = 0;
    const frozen: FrozenLine[] = seedPaidPeriod.lines.map((l) => {
      const adjustments: PayAdjustment[] = [
        ...l.bonuses.map((b) => ({ id: `seedadj_${++n}`, kind: "bonus" as const, label: b.label, amount: m(b.minor), source: "manual" as const })),
        ...l.deductions.map((b) => ({ id: `seedadj_${++n}`, kind: "deduction" as const, label: b.label, amount: m(b.minor), source: "manual" as const })),
        ...l.advances.map((b) => ({ id: `seedadj_${++n}`, kind: "advance" as const, label: b.label, amount: m(b.minor), source: "manual" as const })),
      ];
      const sum = (xs: { minor: number }[]) => xs.reduce((a, b) => a + b.minor, 0);
      const gross = l.baseMinor + l.overtimeMinor + sum(l.bonuses);
      const paidOn = addDaysToLocalDate(to, l.payment.paidD) > today ? today : addDaysToLocalDate(to, l.payment.paidD);
      payments[l.staffId] = { status: "paid", paidOn, method: l.payment.method, reference: "reference" in l.payment ? l.payment.reference : undefined, receipt: "receipt" in l.payment && l.payment.receipt ? { name: l.payment.receipt, url: "/mock/admin/invoice-sample.pdf" } : undefined, recordedBy: "Adjoa Asante" };
      const sal = salaries.get(l.staffId);
      return {
        staffId: l.staffId,
        basis: sal?.basis ?? "salary",
        hoursWorked: l.hoursWorked,
        overtimeHours: l.overtimeHours,
        base: m(l.baseMinor),
        overtime: m(l.overtimeMinor),
        bonuses: m(sum(l.bonuses)),
        deductions: m(sum(l.deductions)),
        advances: m(sum(l.advances)),
        gross: m(gross),
        net: m(gross - sum(l.deductions) - sum(l.advances)),
        adjustments,
        basisNote: sal?.basis === "hourly" ? `${l.hoursWorked - l.overtimeHours} h at the hourly rate` : "Monthly salary",
      };
    });
    periods.set(seedPaidPeriod.id, { id: seedPaidPeriod.id, householdId: hid, from, to, status: "paid", adjustments: [], frozen, payments, approvedBy: "Adjoa Asante", approvedOn: to, version: 3 });
    const nowFrom = monthStart(today);
    periods.set(seedDraftPeriod.id, {
      id: seedDraftPeriod.id,
      householdId: seedDraftPeriod.householdId,
      from: nowFrom,
      to: monthEnd(nowFrom),
      status: "draft",
      adjustments: seedDraftPeriod.adjustments.map((a) => ({ ...a, source: "manual" as const })),
      payments: {},
      version: 1,
    });
  }
  const vendors = new Map<string, StoredVendor>();
  for (const v of seedVendors) vendors.set(v.id, { ...v, archived: false, version: 1 });
  const schedules = new Map<string, StoredSchedule>();
  for (const s of seedSchedules) {
    const { nextD, ...rest } = s;
    schedules.set(s.id, { ...rest, nextDue: addDaysToLocalDate(todayOf(s.householdId), nextD), active: true, version: 1 });
  }
  const jobs = new Map<string, StoredJob>();
  for (const j of seedJobs) {
    const { d, ...rest } = j;
    jobs.set(j.id, { ...rest, date: addDaysToLocalDate(todayOf(j.householdId), d), recordedBy: "Kofi Asante" });
  }
  const expenses = new Map<string, StoredExpense>();
  for (const e of seedExpenses) {
    const { d, ...rest } = e;
    expenses.set(e.id, { ...rest, date: addDaysToLocalDate(todayOf(e.householdId), d) });
  }
  const budgets = new Map<string, number>();
  for (const b of seedCategoryBudgets) budgets.set(`${b.householdId}~${b.category}`, b.monthlyMinor);
  const rules = new Map<string, StoredRule>();
  for (const r of seedRewardRules) rules.set(r.id, { ...r, version: 1 });
  const awards = new Map<string, StoredAward>();
  const nameOf = (id: string) => store().people.find((p) => p.id === id)?.name ?? "Someone";
  for (const a of seedAwards) {
    const { d, byId, ...rest } = a;
    awards.set(a.id, { ...rest, at: `${addDaysToLocalDate(todayOf(a.householdId), d)}T17:00:00.000Z`, by: nameOf(byId) });
  }
  const bonuses = new Map<string, StoredBonus>();
  for (const b of seedBonuses) {
    const { d, requestedById, amountMinor, ...rest } = b;
    bonuses.set(b.id, { ...rest, minor: amountMinor, requestedBy: nameOf(requestedById), requestedOn: addDaysToLocalDate(todayOf(b.householdId), d), version: 1 });
  }
  const reminders = new Map<string, StoredReminder>();
  for (const r of seedAssistantReminders) reminders.set(r.id, { id: r.id, householdId: r.householdId, title: r.title, date: addDaysToLocalDate(todayOf(r.householdId), r.d), by: nameOf(r.byId), done: false, version: 1 });
  return {
    salaries,
    periods,
    vendors,
    schedules,
    jobs,
    expenses,
    budgets,
    rules,
    awards,
    bonuses,
    reminders,
    proposals: new Map<string, AssistantProposal & { householdId: string; applied?: boolean }>(),
    idempotency: new Map<string, unknown>(),
    seq: 0,
  };
}

const opsDb = defineDomainStore("household-ops", build);
const nextId = (prefix: string) => `${prefix}_${++opsDb().seq}`;
function once<T>(key: string, fn: () => T): T {
  const db = opsDb();
  if (db.idempotency.has(key)) return db.idempotency.get(key) as T;
  const r = fn();
  db.idempotency.set(key, r);
  return r;
}
const bad = (field: string, message: string) => validation([{ field, code: "invalid", message }]);
const stale = (what: string) => problem(412, "precondition_failed", "Changed elsewhere", `${what} changed while you were editing. We've loaded the latest version.`);
const isDate = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);

/** Full HomeConnect only: a camp Lite household keeps Lite until it upgrades; a lapsed plan is read-only elsewhere. */
function opsWho(session: Session, householdId: string): Who {
  const w = who(session, householdId);
  if (isLite(w.h) && w.h.sub.plan === "lite") throw problem(423, "plan_locked", "Full HomeConnect", "Upgrade this household to use full HomeConnect here. HomeConnect Lite keeps working in your camp.", { feature: "hc.core" } as never);
  if (!w.features.includes("hc.core")) throw problem(423, "plan_locked", "Plan ended", "Your household's plan has ended. Choose a plan to use HomeConnect again. Your records are kept.", { feature: "hc.core" } as never);
  return w;
}
const money = (w: Who, minor: number): Money => ({ amountMinor: Math.round(minor), currency: w.h.currency });
const actor = (w: Who) => w.person.name;

function staffOf(w: Who, staffId: string): StoredStaff {
  const s = hcDb().staff.get(staffId);
  if (!s || s.householdId !== w.h.id) throw notFound();
  return s;
}
const staffRef = (s: { id: string; name: string }): Ref => ({ id: s.id, name: s.name });
const staffName = (id: string) => hcDb().staff.get(id)?.name ?? "Former staff";
const endedBefore = (s: StoredStaff, date: string) => s.status === "invited" || Boolean(s.employment.endDate && s.employment.endDate < date);
const propRef = (w: Who, id?: string): Ref | undefined => {
  const p = id ? householdsDb().properties.get(id) : undefined;
  return p && p.householdId === w.h.id ? { id: p.id, name: p.name } : undefined;
};

// ---- Payroll ------------------------------------------------------------------------------------------------------

function payrollWho(session: Session, householdId: string) {
  const w = opsWho(session, householdId);
  need(w, "payroll.view");
  feature(w, "hc.payroll", "Payroll");
  return w;
}

function salaryDto(w: Who, s: StoredSalary): SalaryRecord {
  return { staff: { id: s.staffId, name: staffName(s.staffId) }, basis: s.basis, rate: money(w, s.rateMinor), period: s.period, overtimeMultiplier: s.overtimeMultiplier, standardHoursPerWeek: s.standardHoursPerWeek, effectiveFrom: s.effectiveFrom, version: s.version };
}

/** Worked hours and overtime from check-ins: overtime is time over the standard hours in each week. */
function hoursFor(w: Who, staffId: string, from: string, to: string, standardHoursPerWeek: number) {
  const weeks = new Map<string, number>();
  for (const a of hcDb().attendance.values()) {
    if (a.staffId !== staffId || a.date < from || a.date > to || !a.checkInAt || !a.checkOutAt) continue;
    const mins = Math.max(0, Math.round((new Date(a.checkOutAt).getTime() - new Date(a.checkInAt).getTime()) / 60_000));
    const wd = (new Date(`${a.date}T12:00:00Z`).getUTCDay() + 6) % 7;
    const wk = addDaysToLocalDate(a.date, -wd);
    weeks.set(wk, (weeks.get(wk) ?? 0) + mins);
  }
  let worked = 0;
  let overtime = 0;
  for (const m of weeks.values()) {
    worked += m;
    overtime += Math.max(0, m - standardHoursPerWeek * 60);
  }
  return { worked: Math.round((worked / 60) * 10) / 10, overtime: Math.round((overtime / 60) * 10) / 10 };
}

function adjustmentsFor(w: Who, p: StoredPeriod, staffId: string): PayAdjustment[] {
  const db = opsDb();
  const manual = p.adjustments.filter((a) => a.staffId === staffId).map((a) => ({ id: a.id, kind: a.kind, label: a.label, amount: money(w, a.minor), source: a.source, bonusId: a.bonusId }));
  const rewards = [...db.bonuses.values()]
    .filter((b) => b.periodId === p.id && b.staffId === staffId && b.status === "approved")
    .map((b) => ({ id: `bonus~${b.id}`, kind: "bonus" as const, label: b.reason, amount: money(w, b.minor), source: "reward" as const, bonusId: b.id }));
  return [...rewards, ...manual];
}

function liveLine(w: Who, p: StoredPeriod, sal: StoredSalary): Omit<PayLine, "payment"> {
  const s = hcDb().staff.get(sal.staffId)!;
  const { worked, overtime } = hoursFor(w, sal.staffId, p.from, p.to, sal.standardHoursPerWeek);
  const days = daysBetween(p.from, p.to) + 1;
  const fullMonth = p.from === monthStart(p.from) && p.to === monthEnd(p.from);
  let base: number;
  let hourly: number;
  let basisNote: string;
  const fmt = (minor: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: w.h.currency }).format(minor / 100);
  if (sal.basis === "hourly") {
    hourly = sal.rateMinor;
    base = (worked - overtime) * sal.rateMinor;
    basisNote = `${Math.round((worked - overtime) * 10) / 10} h × ${fmt(sal.rateMinor)}`;
  } else if (sal.period === "monthly") {
    base = fullMonth ? sal.rateMinor : (sal.rateMinor * 12 * days) / 365;
    hourly = (sal.rateMinor * 12) / 52 / Math.max(1, sal.standardHoursPerWeek);
    basisNote = fullMonth ? "Monthly salary" : `Monthly salary for ${days} days`;
  } else {
    base = (sal.rateMinor * days) / 7;
    hourly = sal.rateMinor / Math.max(1, sal.standardHoursPerWeek);
    basisNote = `Weekly salary for ${days} days`;
  }
  // Someone who started or left inside the period is paid for their days only (salary).
  if (sal.basis === "salary") {
    const start = s.employment.startDate > p.from ? s.employment.startDate : p.from;
    const end = s.employment.endDate && s.employment.endDate < p.to ? s.employment.endDate : p.to;
    const worked = Math.max(0, daysBetween(start, end) + 1);
    if (worked < days) {
      base = (base * worked) / days;
      basisNote = `${basisNote}, ${worked} of ${days} days`;
    }
  }
  const ot = overtime * hourly * sal.overtimeMultiplier;
  const adjustments = adjustmentsFor(w, p, sal.staffId);
  const sum = (k: PayAdjustmentKind) => adjustments.filter((a) => a.kind === k).reduce((n, a) => n + a.amount.amountMinor, 0);
  const gross = Math.round(base) + Math.round(ot) + sum("bonus");
  return {
    staff: staffRef(s),
    basis: sal.basis,
    hoursWorked: worked,
    overtimeHours: overtime,
    base: money(w, base),
    overtime: money(w, ot),
    bonuses: money(w, sum("bonus")),
    deductions: money(w, sum("deduction")),
    advances: money(w, sum("advance")),
    gross: money(w, gross),
    net: money(w, gross - sum("deduction") - sum("advance")),
    adjustments,
    basisNote,
  };
}

function linesOf(w: Who, p: StoredPeriod): PayLine[] {
  const db = opsDb();
  const rows: Omit<PayLine, "payment">[] = p.frozen
    ? p.frozen.map(({ staffId, ...l }) => ({ ...l, staff: { id: staffId, name: staffName(staffId) } }))
    : [...db.salaries.values()]
        .filter((sal) => sal.householdId === w.h.id && sal.effectiveFrom <= p.to)
        .filter((sal) => {
          const s = hcDb().staff.get(sal.staffId);
          return s && !endedBefore(s, p.from) && s.employment.startDate <= p.to;
        })
        .map((sal) => liveLine(w, p, sal));
  return rows.map((l) => ({ ...l, payment: p.payments[l.staff.id] ?? { status: "unpaid" } })).sort((a, b) => a.staff.name.localeCompare(b.staff.name));
}

function summaryOf(w: Who, p: StoredPeriod, lines = linesOf(w, p)): PayPeriodSummary {
  return {
    id: p.id,
    label: monthLabel(p.from, p.to),
    from: p.from,
    to: p.to,
    status: p.status,
    staffCount: lines.length,
    gross: money(w, lines.reduce((n, l) => n + l.gross.amountMinor, 0)),
    net: money(w, lines.reduce((n, l) => n + l.net.amountMinor, 0)),
    paidCount: lines.filter((l) => l.payment.status === "paid").length,
  };
}
function periodDto(w: Who, p: StoredPeriod): PayPeriod {
  const lines = linesOf(w, p);
  return { ...summaryOf(w, p, lines), lines, approvedBy: p.approvedBy, approvedOn: p.approvedOn, version: p.version };
}
function periodOf(w: Who, id: string): StoredPeriod {
  const p = opsDb().periods.get(id);
  if (!p || p.householdId !== w.h.id) throw notFound();
  return p;
}
function periodsOf(w: Who) {
  return [...opsDb().periods.values()].filter((p) => p.householdId === w.h.id).sort((a, b) => b.from.localeCompare(a.from));
}
/** The draft period an approved bonus joins: the one covering today, else the earliest draft. */
function openPeriodFor(householdId: string, today: string): StoredPeriod | undefined {
  const drafts = [...opsDb().periods.values()].filter((p) => p.householdId === householdId && p.status === "draft").sort((a, b) => a.from.localeCompare(b.from));
  return drafts.find((p) => p.from <= today && p.to >= today) ?? drafts[0];
}

// ---- Budgets and spending -----------------------------------------------------------------------------------------

/** Every spend in a range: grocery months, paid pay lines, maintenance costs and bills. */
function spendEntries(w: Who, from: string, to: string): SpendEntry[] {
  const db = opsDb();
  const out: SpendEntry[] = [];
  const primary = propertyList(w).find((p) => p.primary);
  // Groceries: one entry per month, the figure the grocery Budgets tab shows.
  for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = shiftMonth(m, 1)) {
    const minor = groceryActualMinor(w.h.id, w.h.timeZone, w.today, m);
    if (!minor) continue;
    const end = monthEnd(`${m}-01`);
    const date = end > w.today ? w.today : end;
    if (date < from || date > to) continue;
    out.push({ id: `gr~${m}`, date, category: "groceries", property: primary ? { id: primary.id, name: primary.name } : undefined, description: `Groceries, ${monthLabel(`${m}-01`, monthEnd(`${m}-01`))}`, amount: money(w, minor), source: "groceries" });
  }
  // Staff pay: paid lines on the day they were paid. Without payroll.view, one total per period (no one's pay shows).
  const seesPay = w.perms.includes("payroll.view") && w.features.includes("hc.payroll");
  const staff = staffList(w);
  for (const p of periodsOf(w)) {
    const paid = linesOf(w, p).filter((l) => l.payment.status === "paid" && l.payment.paidOn && l.payment.paidOn >= from && l.payment.paidOn <= to);
    if (!paid.length) continue;
    if (seesPay)
      for (const l of paid)
        out.push({ id: `pay~${p.id}~${l.staff.id}`, date: l.payment.paidOn!, category: "staff", property: propRef(w, staff.find((s) => s.id === l.staff.id)?.propertyIds[0]), description: `Pay: ${l.staff.name} (${monthLabel(p.from, p.to)})`, amount: l.net, source: "payroll" });
    else
      out.push({ id: `pay~${p.id}`, date: paid.map((l) => l.payment.paidOn!).sort().at(-1)!, category: "staff", description: `Staff pay, ${monthLabel(p.from, p.to)} (${paid.length} people)`, amount: money(w, paid.reduce((n, l) => n + l.net.amountMinor, 0)), source: "payroll" });
  }
  for (const j of db.jobs.values())
    if (j.householdId === w.h.id && j.costMinor && j.date >= from && j.date <= to)
      out.push({ id: `job~${j.id}`, date: j.date, category: "maintenance", property: propRef(w, j.propertyId), description: `Maintenance: ${j.title}`, amount: money(w, j.costMinor), source: "maintenance" });
  for (const e of db.expenses.values())
    if (e.householdId === w.h.id && e.date >= from && e.date <= to) out.push({ id: e.id, date: e.date, category: e.category, property: propRef(w, e.propertyId), description: e.description, amount: money(w, e.minor), source: "manual" });
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.description.localeCompare(b.description));
}

function budgetReport(w: Who, month: string): HouseholdBudgetReport {
  const db = opsDb();
  const budgetOf = (c: BudgetCategory) => db.budgets.get(`${w.h.id}~${c}`) ?? 0;
  const actualIn = (m: string) => {
    const by = new Map<BudgetCategory, number>();
    for (const e of spendEntries(w, `${m}-01`, monthEnd(`${m}-01`))) by.set(e.category, (by.get(e.category) ?? 0) + e.amount.amountMinor);
    return by;
  };
  const now = actualIn(month);
  const total = CATEGORIES.reduce((n, c) => n + budgetOf(c), 0);
  return {
    month,
    categories: CATEGORIES.map((c) => ({ category: c, budget: money(w, budgetOf(c)), actual: money(w, now.get(c) ?? 0) })),
    history: [5, 4, 3, 2, 1, 0].map((n) => {
      const m = shiftMonth(month, -n);
      const a = n === 0 ? now : actualIn(m);
      return { month: m, budget: money(w, total), actual: money(w, [...a.values()].reduce((x, y) => x + y, 0)) };
    }),
  };
}

// ---- Maintenance --------------------------------------------------------------------------------------------------

function assigneeDto(w: Who, a?: { kind: "vendor" | "staff"; id: string }): MaintenanceAssignee | undefined {
  if (!a) return undefined;
  if (a.kind === "vendor") {
    const v = opsDb().vendors.get(a.id);
    return v && v.householdId === w.h.id ? { kind: "vendor", id: v.id, name: v.name } : undefined;
  }
  const s = hcDb().staff.get(a.id);
  return s && s.householdId === w.h.id ? { kind: "staff", id: s.id, name: s.name } : undefined;
}
function checkAssignee(w: Who, a: { kind: "vendor" | "staff"; id: string } | undefined) {
  if (!a) return;
  if (a.kind === "vendor") {
    const v = opsDb().vendors.get(a.id);
    if (!v || v.householdId !== w.h.id || v.archived) throw bad("assignee", "Choose one of your vendors.");
  } else {
    const s = hcDb().staff.get(a.id);
    if (!s || s.householdId !== w.h.id || endedBefore(s, w.today)) throw bad("assignee", "Choose someone who works for you now.");
  }
}
function scheduleDto(w: Who, s: StoredSchedule): MaintenanceSchedule {
  const last = [...opsDb().jobs.values()].filter((j) => j.scheduleId === s.id).sort((a, b) => b.date.localeCompare(a.date))[0];
  const state = !s.active ? "paused" : s.nextDue < w.today ? "overdue" : daysBetween(w.today, s.nextDue) <= s.remindDaysBefore ? "due_soon" : "scheduled";
  const { householdId: _h, propertyId, assignee, estimatedMinor, ...rest } = s;
  void _h;
  return { ...rest, property: propRef(w, propertyId) ?? { id: propertyId, name: "Removed property" }, assignee: assigneeDto(w, assignee), estimatedCost: estimatedMinor !== undefined ? money(w, estimatedMinor) : undefined, state, lastDoneOn: last?.date };
}
function jobDto(w: Who, j: StoredJob): MaintenanceJob {
  const { householdId: _h, propertyId, assignee, costMinor, ...rest } = j;
  void _h;
  return { ...rest, property: propRef(w, propertyId) ?? { id: propertyId, name: "Removed property" }, assignee: assigneeDto(w, assignee), cost: costMinor !== undefined ? money(w, costMinor) : undefined };
}
function vendorDto(v: StoredVendor): Vendor {
  const jobs = [...opsDb().jobs.values()].filter((j) => j.assignee?.kind === "vendor" && j.assignee.id === v.id);
  const { householdId: _h, ...rest } = v;
  void _h;
  return { ...rest, jobCount: jobs.length, lastJobOn: jobs.map((j) => j.date).sort().at(-1) };
}
function nextFrom(date: string, every: number, unit: "week" | "month" | "year") {
  return unit === "week" ? addDaysToLocalDate(date, every * 7) : addMonths(date, unit === "month" ? every : every * 12);
}
function maintWho(session: Session, householdId: string) {
  const w = opsWho(session, householdId);
  need(w, "maintenance.view");
  return w;
}
function maintWrite(session: Session, householdId: string) {
  const w = maintWho(session, householdId);
  need(w, "properties.manage");
  return w;
}
function checkCost(minor: number | undefined, field = "costMinor") {
  if (minor !== undefined && (!Number.isInteger(minor) || minor < 0 || minor > 100_000_000)) throw bad(field, "Enter an amount of zero or more.");
}

// ---- Rewards ------------------------------------------------------------------------------------------------------

function ruleDto(w: Who, r: StoredRule): RewardRule {
  const { householdId: _h, bonusMinor, ...rest } = r;
  void _h;
  return { ...rest, bonus: bonusMinor ? money(w, bonusMinor) : undefined };
}
function bonusDto(w: Who, b: StoredBonus): Bonus {
  const db = opsDb();
  const rule = b.ruleId ? db.rules.get(b.ruleId) : undefined;
  const p = b.periodId ? db.periods.get(b.periodId) : undefined;
  const { householdId: _h, staffId, minor, ruleId: _r, periodId: _p, ...rest } = b;
  void _h;
  void _r;
  void _p;
  return { ...rest, staff: { id: staffId, name: staffName(staffId) }, amount: money(w, minor), rule: rule ? { id: rule.id, name: rule.name } : undefined, payPeriod: p ? { id: p.id, name: monthLabel(p.from, p.to) } : undefined };
}
function awardDto(a: StoredAward): Award {
  const r = a.ruleId ? opsDb().rules.get(a.ruleId) : undefined;
  const { householdId: _h, staffId, ruleId: _r, ...rest } = a;
  void _h;
  void _r;
  return { ...rest, staff: { id: staffId, name: staffName(staffId) }, rule: r ? { id: r.id, name: r.name } : undefined };
}

/** Who meets each rule over its window (ending yesterday) and hasn't been awarded it inside that window. */
function candidates(w: Who): RewardCandidate[] {
  const db = opsDb();
  const hc = hcDb();
  const out: RewardCandidate[] = [];
  const staff = [...hc.staff.values()].filter((s) => s.householdId === w.h.id && !endedBefore(s, w.today) && s.status !== "invited");
  for (const r of db.rules.values()) {
    if (r.householdId !== w.h.id || !r.active || r.kind === "custom") continue;
    const to = addDaysToLocalDate(w.today, -1);
    const from = addDaysToLocalDate(w.today, -r.periodDays);
    for (const s of staff) {
      const already = [...db.awards.values()].some((a) => a.staffId === s.id && a.ruleId === r.id && a.at.slice(0, 10) >= from);
      if (already) continue;
      if (r.kind === "perfect_attendance") {
        if (!s.schedule.length) continue;
        let scheduled = 0;
        let ok = true;
        for (let d = from; d <= to && ok; d = addDaysToLocalDate(d, 1)) {
          const sch = scheduleOn(s.schedule, d);
          if (!sch || d < s.employment.startDate) continue;
          if (leaveOn(w.h.id, s.personId ?? s.id, d)?.status === "approved") {
            ok = false;
            continue;
          }
          scheduled++;
          const a = [...hc.attendance.values()].find((x) => x.staffId === s.id && x.date === d);
          if (!a?.checkInAt || minutesInZone(a.checkInAt, w.h.timeZone) > minutes(sch.start) + 10) ok = false;
        }
        if (ok && scheduled >= 3) out.push({ rule: { id: r.id, name: r.name }, staff: staffRef(s), reason: `On time for all ${scheduled} scheduled days in the last ${r.periodDays} days.`, points: r.points, bonus: r.bonusMinor ? money(w, r.bonusMinor) : undefined });
      } else {
        const pid = s.personId ?? s.id;
        let done = 0;
        for (const [k, o] of hc.occStates) {
          const [taskId, date] = k.split("~");
          if (!date || date < from || date > to || (o.status !== "completed" && o.status !== "verified")) continue;
          const t = hc.tasks.get(taskId!);
          if (t?.householdId === w.h.id && (o.assigneeId ?? t.assigneeId) === pid) done++;
        }
        if (done >= (r.threshold ?? 1)) out.push({ rule: { id: r.id, name: r.name }, staff: staffRef(s), reason: `Completed ${done} tasks in the last ${r.periodDays} days.`, points: r.points, bonus: r.bonusMinor ? money(w, r.bonusMinor) : undefined });
      }
    }
  }
  return out;
}

function rewardsWho(session: Session, householdId: string) {
  const w = opsWho(session, householdId);
  need(w, "staff.manage");
  return w;
}

// ---- Assistant ----------------------------------------------------------------------------------------------------

function assistantWho(session: Session, householdId: string) {
  const w = opsWho(session, householdId);
  need(w, "assistant.use");
  feature(w, "hc.ai", "The Household Assistant");
  return w;
}
function context(w: Who) {
  const hc = hcDb();
  const onDuty = [...hc.staff.values()].filter((s) => s.householdId === w.h.id && !endedBefore(s, w.today) && s.status !== "invited" && scheduleOn(s.schedule, w.today) && leaveOn(w.h.id, s.personId ?? s.id, w.today)?.status !== "approved");
  const low = [...hc.inventory.values()].filter((i) => i.householdId === w.h.id && i.lowAt !== undefined && i.quantity <= i.lowAt);
  const due = [...opsDb().schedules.values()].filter((s) => s.householdId === w.h.id && s.active && daysBetween(w.today, s.nextDue) <= s.remindDaysBefore);
  const tasksToday = [...hc.occStates.keys()].filter((k) => k.endsWith(`~${w.today}`) && hc.tasks.get(k.split("~")[0]!)?.householdId === w.h.id).length;
  return { onDuty, low, due, tasksToday };
}
const HIRE = /\b(hire|hiring|recruit|employ|fire|firing|dismiss|let .* go|sack)\b/;
const SCHEDULE_CHANGE = /\b(change|move|swap|extend|shorten|update|cut|add)\b[^.?!]*\b(shift|shifts|schedule|schedules|hours|rota|day off|days off)\b/;
const STAFF_WORDS = /\b(staff|lucía|lucia|samuel|david|rob|nanny|cook|driver|housekeeper|gardener|her|his|their)\b/;

function proposalsFor(w: Who, prompt: string) {
  const p = prompt.toLowerCase();
  const { onDuty, low, due } = context(w);
  const db = opsDb();
  const out: AssistantProposal[] = [];
  const who = onDuty.find((s) => s.employment.jobRole === "housekeeper") ?? onDuty[0];
  const assignee = who ? staffRef({ id: who.personId ?? who.id, name: who.name }) : undefined;
  const add = (x: Omit<AssistantProposal, "id">) => {
    const id = nextId("prop");
    db.proposals.set(id, { ...x, id, householdId: w.h.id });
    out.push({ ...x, id });
  };
  const guests = /\b(guest|guests|party|visit|visitors|dinner|birthday|hosting)\b/.test(p);
  const shopping = /\b(shop|shopping|grocer|groceries|buy|pantry|low|order)\b/.test(p);
  const reminders = /\b(remind|reminder|maintenance|service|due|repair)\b/.test(p);
  const checklist = /\b(checklist|clean|tidy|morning|evening|routine|prepare|prep)\b/.test(p);
  const any = guests || shopping || reminders || checklist;
  if (guests) {
    add({ kind: "checklist", title: "Guest preparation checklist", detail: assignee ? `For ${assignee.name} today. They tick it off in their workspace.` : "A one-off checklist for today.", items: ["Make up the guest room with fresh linen", "Clean the guest bathroom and restock towels", "Set the dining table", "Clear the entrance and coat closet", "Check drinks and ice"], date: w.today, assignee });
    add({ kind: "shopping", title: "Shopping for your guests", detail: "Added as grocery requests for review, unless you approve groceries.", items: ["Sparkling water", "Fresh flowers", "Cheese selection", "Bread rolls", "Ice"] });
  }
  if (shopping || (!any && low.length)) {
    if (low.length) add({ kind: "shopping", title: `Restock ${low.length} low pantry item${low.length === 1 ? "" : "s"}`, detail: "These are at or below the low-stock level you set.", items: low.map((i) => i.name) });
    else if (shopping) add({ kind: "shopping", title: "Weekly staples", detail: "Nothing in the pantry is low. These are the usual weekly items.", items: ["Milk", "Eggs", "Bread", "Fruit", "Vegetables"] });
  }
  if (reminders || (!any && due.length)) {
    for (const s of due.slice(0, 3)) {
      const overdue = s.nextDue < w.today;
      add({ kind: "reminder", title: `${overdue ? "Overdue" : "Due"}: ${s.title}`, detail: `${propRef(w, s.propertyId)?.name ?? "Property"} · ${overdue ? `was due ${s.nextDue}` : `due ${s.nextDue}`}. A reminder for you, not a booking.`, items: [], date: overdue ? w.today : addDaysToLocalDate(s.nextDue, -1) });
    }
    if (!due.length && reminders) add({ kind: "reminder", title: "Check upcoming maintenance", detail: "Nothing is due soon. A reminder to look again in two weeks.", items: [], date: addDaysToLocalDate(w.today, 14) });
  }
  if (checklist || !any) {
    const evening = /\b(evening|night)\b/.test(p);
    add({ kind: "checklist", title: evening ? "Evening reset" : "Morning reset", detail: assignee ? `For ${assignee.name} today.` : "A one-off checklist for today.", items: evening ? ["Load and run the dishwasher", "Wipe kitchen counters", "Take out the bins", "Lock doors and set the alarm"] : ["Open blinds and air the rooms", "Empty the dishwasher", "Make the beds", "Quick tidy of the living room", "Check the day's deliveries"], date: w.today, assignee });
  }
  return out;
}

// ---- Adapter ------------------------------------------------------------------------------------------------------

export const householdOpsMock: HouseholdOpsApi = {
  // ---- Payroll ----
  async payrollOverview(session, householdId) {
    await delay();
    const w = payrollWho(session, householdId);
    const db = opsDb();
    const salaries = [...db.salaries.values()].filter((s) => s.householdId === w.h.id).map((s) => salaryDto(w, s)).sort((a, b) => a.staff.name.localeCompare(b.staff.name));
    const withoutSalary = [...hcDb().staff.values()].filter((s) => s.householdId === w.h.id && !endedBefore(s, w.today) && !db.salaries.has(s.id)).map(staffRef);
    const periods = periodsOf(w);
    const history: PayHistoryRow[] = periods.flatMap((p) =>
      linesOf(w, p).map((l) => ({ periodId: p.id, period: monthLabel(p.from, p.to), from: p.from, to: p.to, staff: l.staff, gross: l.gross, bonuses: l.bonuses, deductions: l.deductions, advances: l.advances, net: l.net, status: l.payment.status, paidOn: l.payment.paidOn, method: l.payment.method })),
    );
    return { salaries, withoutSalary, periods: periods.map((p) => summaryOf(w, p)), history };
  },

  async payPeriod(session, householdId, periodId) {
    await delay();
    const w = payrollWho(session, householdId);
    return periodDto(w, periodOf(w, periodId));
  },

  async saveSalary(session, householdId, staffId, input, version) {
    await delay();
    const w = payrollWho(session, householdId);
    const s = staffOf(w, staffId);
    const errs: { field: string; code: string; message: string }[] = [];
    if (input.basis !== "salary" && input.basis !== "hourly") errs.push({ field: "basis", code: "required", message: "Choose salary or hourly." });
    if (!Number.isInteger(input.rateMinor) || input.rateMinor <= 0 || input.rateMinor > 100_000_000) errs.push({ field: "rateMinor", code: "min", message: "Enter a pay rate above zero." });
    if (!["weekly", "biweekly", "monthly"].includes(input.period)) errs.push({ field: "period", code: "required", message: "Choose how often they're paid." });
    if (!(input.overtimeMultiplier >= 1 && input.overtimeMultiplier <= 3)) errs.push({ field: "overtimeMultiplier", code: "range", message: "Use an overtime rate between 1× and 3×." });
    if (!(input.standardHoursPerWeek > 0 && input.standardHoursPerWeek <= 80)) errs.push({ field: "standardHoursPerWeek", code: "range", message: "Enter between 1 and 80 hours a week." });
    if (!isDate(input.effectiveFrom)) errs.push({ field: "effectiveFrom", code: "required", message: "Choose the date this pay starts." });
    if (endedBefore(s, w.today) && s.status !== "invited") errs.push({ field: "staffId", code: "inactive", message: `${s.name} no longer works for you.` });
    if (errs.length) throw validation(errs);
    const db = opsDb();
    const cur = db.salaries.get(staffId);
    if ((cur?.version ?? 0) !== version) throw stale("This pay record");
    const next: StoredSalary = { householdId: w.h.id, staffId, basis: input.basis, rateMinor: input.rateMinor, period: input.period, overtimeMultiplier: input.overtimeMultiplier, standardHoursPerWeek: input.standardHoursPerWeek, effectiveFrom: input.effectiveFrom, version: (cur?.version ?? 0) + 1 };
    db.salaries.set(staffId, next);
    s.history.unshift({ id: `${staffId}_pay_${Date.now()}`, at: new Date().toISOString(), actor: actor(w), action: cur ? "Pay changed" : "Pay set", detail: `From ${input.effectiveFrom}` });
    return salaryDto(w, next);
  },

  async createPayPeriod(session, householdId, input, key) {
    await delay();
    const w = payrollWho(session, householdId);
    if (!isDate(input.from) || !isDate(input.to) || input.to < input.from) throw bad("to", "The last day can't be before the first.");
    if (daysBetween(input.from, input.to) > 31) throw bad("to", "A pay period can be up to 31 days.");
    if (input.from > addDaysToLocalDate(w.today, 31)) throw bad("from", "Start a pay period within the next month.");
    const periods = periodsOf(w);
    if (periods.some((p) => p.from <= input.to && p.to >= input.from)) throw conflict("period_overlap", "This overlaps a pay period you already have.");
    if (periods.filter((p) => p.status === "draft").length >= 2) throw conflict("open_period", "Approve or remove an open pay period first.");
    return once(`pp:${w.h.id}:${key}`, () => {
      const p: StoredPeriod = { id: nextId("pp"), householdId: w.h.id, from: input.from, to: input.to, status: "draft", adjustments: [], payments: {}, version: 1 };
      opsDb().periods.set(p.id, p);
      // Approved bonuses that were waiting for a pay period join this one.
      for (const b of opsDb().bonuses.values()) if (b.householdId === w.h.id && b.status === "approved" && !b.periodId) b.periodId = p.id;
      return periodDto(w, p);
    });
  },

  async addPayAdjustment(session, householdId, periodId, staffId, input, key) {
    await delay();
    const w = payrollWho(session, householdId);
    const p = periodOf(w, periodId);
    staffOf(w, staffId);
    if (p.status !== "draft") throw conflict("period_locked", "This pay period is approved. Its figures can't change.");
    if (!linesOf(w, p).some((l) => l.staff.id === staffId)) throw bad("staffId", "This person isn't in this pay period.");
    const errs: { field: string; code: string; message: string }[] = [];
    if (!["bonus", "deduction", "advance"].includes(input.kind)) errs.push({ field: "kind", code: "required", message: "Choose bonus, deduction or advance." });
    if (!input.label.trim() || input.label.length > 80) errs.push({ field: "label", code: "required", message: "Say what it's for (up to 80 characters)." });
    if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0 || input.amountMinor > 10_000_000) errs.push({ field: "amountMinor", code: "min", message: "Enter an amount above zero." });
    if (errs.length) throw validation(errs);
    return once(`adj:${w.h.id}:${key}`, () => {
      p.adjustments.push({ id: nextId("adj"), staffId, kind: input.kind, label: input.label.trim(), minor: input.amountMinor, source: "manual" });
      p.version++;
      return periodDto(w, p);
    });
  },

  async removePayAdjustment(session, householdId, periodId, staffId, adjustmentId, version) {
    await delay();
    const w = payrollWho(session, householdId);
    const p = periodOf(w, periodId);
    if (p.version !== version) throw stale("This pay period");
    if (p.status !== "draft") throw conflict("period_locked", "This pay period is approved. Its figures can't change.");
    if (adjustmentId.startsWith("bonus~")) throw conflict("from_rewards", "This bonus was approved in Rewards. Decline it there instead.");
    const i = p.adjustments.findIndex((a) => a.id === adjustmentId && a.staffId === staffId);
    if (i < 0) throw notFound();
    p.adjustments.splice(i, 1);
    p.version++;
    return periodDto(w, p);
  },

  async approvePayPeriod(session, householdId, periodId, version) {
    await delay();
    const w = payrollWho(session, householdId);
    const p = periodOf(w, periodId);
    if (p.version !== version) throw stale("This pay period");
    if (p.status !== "draft") throw conflict("already_approved", "This pay period is already approved.");
    if (p.to > addDaysToLocalDate(w.today, 7)) throw conflict("too_early", "You can approve a pay period from a week before it ends.");
    const lines = linesOf(w, p);
    if (!lines.length) throw conflict("empty_period", "No one is in this pay period. Add pay records first.");
    if (lines.some((l) => l.net.amountMinor < 0)) throw conflict("negative_net", "Someone's net pay is below zero. Reduce their deductions or advances first.");
    p.frozen = lines.map(({ staff, payment: _p, ...l }) => (void _p, { ...l, staffId: staff.id }));
    p.status = "approved";
    p.approvedBy = actor(w);
    p.approvedOn = w.today;
    p.version++;
    return periodDto(w, p);
  },

  async recordPayment(session, householdId, periodId, staffId, input, version) {
    await delay();
    const w = payrollWho(session, householdId);
    const p = periodOf(w, periodId);
    if (p.version !== version) throw stale("This pay period");
    if (p.status === "draft") throw conflict("not_approved", "Approve this pay period before recording payments.");
    if (!p.frozen?.some((l) => l.staffId === staffId)) throw notFound();
    if (p.payments[staffId]?.status === "paid") throw conflict("already_paid", "This payment is already recorded as paid.");
    const errs: { field: string; code: string; message: string }[] = [];
    const methods: PaymentMethod[] = ["bank_transfer", "cash", "mobile_money", "cheque"];
    if (!methods.includes(input.method)) errs.push({ field: "method", code: "required", message: "Choose how you paid." });
    if (!isDate(input.paidOn) || input.paidOn > w.today) errs.push({ field: "paidOn", code: "range", message: "Choose today or an earlier date." });
    if ((input.reference ?? "").length > 60) errs.push({ field: "reference", code: "length", message: "Keep the reference under 60 characters." });
    let receipt: Payment["receipt"];
    if (input.receipt) {
      const u = store().uploads.get(input.receipt.uploadId);
      if (!u || u.campId !== `hh:${w.h.id}` || u.status !== "ready") errs.push({ field: "receipt", code: "upload_missing", message: "The receipt didn't finish uploading. Try again." });
      else receipt = { name: input.receipt.name.slice(0, 120), url: mockUploadUrl(input.receipt.uploadId) };
    }
    if (errs.length) throw validation(errs);
    p.payments[staffId] = { status: input.status, paidOn: input.paidOn, method: input.method, reference: input.reference?.trim() || undefined, receipt, recordedBy: actor(w) };
    if (p.frozen.every((l) => p.payments[l.staffId]?.status === "paid")) p.status = "paid";
    p.version++;
    return periodDto(w, p);
  },

  // ---- Budgets and spending ----
  async householdBudgets(session, householdId, month) {
    await delay();
    const w = opsWho(session, householdId);
    need(w, "budgets.view");
    if (!/^\d{4}-\d{2}$/.test(month)) throw bad("month", "Choose a month.");
    return budgetReport(w, month);
  },

  async setHouseholdBudget(session, householdId, category, amountMinor) {
    await delay();
    const w = opsWho(session, householdId);
    need(w, "budgets.view");
    if (!CATEGORIES.includes(category)) throw bad("category", "Choose a category.");
    if (!Number.isInteger(amountMinor) || amountMinor < 0 || amountMinor > 1_000_000_000) throw bad("amountMinor", "Enter an amount of zero or more.");
    opsDb().budgets.set(`${w.h.id}~${category}`, amountMinor);
    return budgetReport(w, w.today.slice(0, 7));
  },

  async spendingReport(session, householdId, range) {
    await delay();
    const w = opsWho(session, householdId);
    need(w, "budgets.view");
    if (!isDate(range.from) || !isDate(range.to) || range.to < range.from) throw bad("range", "Choose a date range.");
    if (daysBetween(range.from, range.to) > 366) throw bad("range", "Choose up to a year.");
    const entries = spendEntries(w, range.from, range.to);
    const group = <K extends string>(key: (e: SpendEntry) => K) => {
      const m = new Map<K, number>();
      for (const e of entries) m.set(key(e), (m.get(key(e)) ?? 0) + e.amount.amountMinor);
      return m;
    };
    const props = group((e) => e.property?.id ?? "");
    const months: string[] = [];
    for (let m = range.from.slice(0, 7); m <= range.to.slice(0, 7); m = shiftMonth(m, 1)) months.push(m);
    const byMonth = group((e) => e.date.slice(0, 7));
    return {
      from: range.from,
      to: range.to,
      entries,
      byCategory: CATEGORIES.map((c) => ({ category: c, amount: money(w, group((e) => e.category).get(c) ?? 0) })),
      byProperty: [...props.entries()].map(([id, minor]) => ({ property: id ? (propRef(w, id) ?? null) : null, amount: money(w, minor) })).sort((a, b) => b.amount.amountMinor - a.amount.amountMinor),
      byMonth: months.map((m) => ({ month: m, amount: money(w, byMonth.get(m) ?? 0) })),
      total: money(w, entries.reduce((n, e) => n + e.amount.amountMinor, 0)),
    };
  },

  async addHouseholdExpense(session, householdId, input, key) {
    await delay();
    const w = opsWho(session, householdId);
    need(w, "budgets.view");
    const errs: { field: string; code: string; message: string }[] = [];
    if (input.category !== "utilities" && input.category !== "other") errs.push({ field: "category", code: "required", message: "Choose utilities or other. Groceries, staff pay and maintenance come from their own records." });
    if (!isDate(input.date) || input.date > w.today) errs.push({ field: "date", code: "range", message: "Choose today or an earlier date." });
    if (!input.description.trim() || input.description.length > 80) errs.push({ field: "description", code: "required", message: "Say what it was for (up to 80 characters)." });
    if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0 || input.amountMinor > 100_000_000) errs.push({ field: "amountMinor", code: "min", message: "Enter an amount above zero." });
    if (input.propertyId && !propRef(w, input.propertyId)) errs.push({ field: "propertyId", code: "invalid", message: "Choose one of your properties." });
    if (errs.length) throw validation(errs);
    return once(`ex:${w.h.id}:${key}`, () => {
      const e: StoredExpense = { id: nextId("ex"), householdId: w.h.id, date: input.date, category: input.category, propertyId: input.propertyId || undefined, description: input.description.trim(), minor: input.amountMinor };
      opsDb().expenses.set(e.id, e);
      return { id: e.id, date: e.date, category: e.category, property: propRef(w, e.propertyId), description: e.description, amount: money(w, e.minor), source: "manual" as const };
    });
  },

  // ---- Maintenance and vendors ----
  async maintenanceOverview(session, householdId) {
    await delay();
    const w = maintWho(session, householdId);
    const db = opsDb();
    const rank = { overdue: 0, due_soon: 1, scheduled: 2, paused: 3 } as const;
    return {
      schedules: [...db.schedules.values()].filter((s) => s.householdId === w.h.id).map((s) => scheduleDto(w, s)).sort((a, b) => rank[a.state] - rank[b.state] || a.nextDue.localeCompare(b.nextDue)),
      jobs: [...db.jobs.values()].filter((j) => j.householdId === w.h.id).map((j) => jobDto(w, j)).sort((a, b) => b.date.localeCompare(a.date)),
      vendors: [...db.vendors.values()].filter((v) => v.householdId === w.h.id).map(vendorDto).sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name)),
      staff: [...hcDb().staff.values()].filter((s) => s.householdId === w.h.id && !endedBefore(s, w.today)).map(staffRef).sort((a, b) => a.name.localeCompare(b.name)),
      properties: propertyList(w).map((p) => ({ id: p.id, name: p.name })),
    };
  },

  async saveMaintenanceSchedule(session, householdId, scheduleId, input, version, key) {
    await delay();
    const w = maintWrite(session, householdId);
    const errs: { field: string; code: string; message: string }[] = [];
    if (!input.title.trim() || input.title.length > 80) errs.push({ field: "title", code: "required", message: "Enter what needs doing (up to 80 characters)." });
    if (!propRef(w, input.propertyId)) errs.push({ field: "propertyId", code: "required", message: "Choose the property." });
    if (!Number.isInteger(input.every) || input.every < 1 || input.every > 52) errs.push({ field: "every", code: "range", message: "Enter a number between 1 and 52." });
    if (!["week", "month", "year"].includes(input.unit)) errs.push({ field: "unit", code: "required", message: "Choose weeks, months or years." });
    if (!isDate(input.nextDue)) errs.push({ field: "nextDue", code: "required", message: "Choose when it's next due." });
    if (!Number.isInteger(input.remindDaysBefore) || input.remindDaysBefore < 0 || input.remindDaysBefore > 60) errs.push({ field: "remindDaysBefore", code: "range", message: "Remind between 0 and 60 days before." });
    if ((input.notes ?? "").length > 500) errs.push({ field: "notes", code: "length", message: "Keep notes under 500 characters." });
    if (errs.length) throw validation(errs);
    checkAssignee(w, input.assignee);
    checkCost(input.estimatedMinor, "estimatedMinor");
    const db = opsDb();
    const fields = { title: input.title.trim(), propertyId: input.propertyId, every: input.every, unit: input.unit, nextDue: input.nextDue, remindDaysBefore: input.remindDaysBefore, assignee: input.assignee, estimatedMinor: input.estimatedMinor, notes: input.notes?.trim() || undefined };
    if (scheduleId) {
      const s = db.schedules.get(scheduleId);
      if (!s || s.householdId !== w.h.id) throw notFound();
      if (s.version !== version) throw stale("This schedule");
      Object.assign(s, fields, { version: s.version + 1 });
      return scheduleDto(w, s);
    }
    if (input.nextDue < w.today) throw bad("nextDue", "Choose today or a later date.");
    return once(`ms:${w.h.id}:${key}`, () => {
      const s: StoredSchedule = { id: nextId("ms"), householdId: w.h.id, active: true, version: 1, ...fields };
      db.schedules.set(s.id, s);
      return scheduleDto(w, s);
    });
  },

  async setMaintenanceScheduleActive(session, householdId, scheduleId, active, version) {
    await delay();
    const w = maintWrite(session, householdId);
    const s = opsDb().schedules.get(scheduleId);
    if (!s || s.householdId !== w.h.id) throw notFound();
    if (s.version !== version) throw stale("This schedule");
    s.active = active;
    if (active && s.nextDue < w.today) s.nextDue = w.today;
    s.version++;
    return scheduleDto(w, s);
  },

  async completeMaintenance(session, householdId, scheduleId, input, key) {
    await delay();
    const w = maintWrite(session, householdId);
    const db = opsDb();
    const s = db.schedules.get(scheduleId);
    if (!s || s.householdId !== w.h.id) throw notFound();
    if (!isDate(input.date) || input.date > w.today) throw bad("date", "Choose today or an earlier date.");
    if ((input.notes ?? "").length > 500) throw bad("notes", "Keep notes under 500 characters.");
    checkAssignee(w, input.assignee);
    checkCost(input.costMinor);
    return once(`mc:${w.h.id}:${key}`, () => {
      const j: StoredJob = { id: nextId("mj"), householdId: w.h.id, propertyId: s.propertyId, scheduleId: s.id, title: s.title, date: input.date, assignee: input.assignee ?? s.assignee, costMinor: input.costMinor, notes: input.notes?.trim() || undefined, recordedBy: actor(w) };
      db.jobs.set(j.id, j);
      // The next one is due one interval after it was done (never in the past).
      let next = nextFrom(input.date, s.every, s.unit);
      while (next < w.today) next = nextFrom(next, s.every, s.unit);
      s.nextDue = next;
      s.version++;
      return { schedule: scheduleDto(w, s), job: jobDto(w, j) };
    });
  },

  async logMaintenanceJob(session, householdId, input, key) {
    await delay();
    const w = maintWrite(session, householdId);
    const errs: { field: string; code: string; message: string }[] = [];
    if (!input.title.trim() || input.title.length > 80) errs.push({ field: "title", code: "required", message: "Enter what was done (up to 80 characters)." });
    if (!propRef(w, input.propertyId)) errs.push({ field: "propertyId", code: "required", message: "Choose the property." });
    if (!isDate(input.date) || input.date > w.today) errs.push({ field: "date", code: "range", message: "Choose today or an earlier date." });
    if (errs.length) throw validation(errs);
    checkAssignee(w, input.assignee);
    checkCost(input.costMinor);
    return once(`mj:${w.h.id}:${key}`, () => {
      const j: StoredJob = { id: nextId("mj"), householdId: w.h.id, propertyId: input.propertyId, title: input.title.trim(), date: input.date, assignee: input.assignee, costMinor: input.costMinor, notes: input.notes?.trim() || undefined, recordedBy: actor(w) };
      opsDb().jobs.set(j.id, j);
      return jobDto(w, j);
    });
  },

  async saveVendor(session, householdId, vendorId, input, version, key) {
    await delay();
    const w = maintWrite(session, householdId);
    const errs: { field: string; code: string; message: string }[] = [];
    if (!input.name.trim() || input.name.length > 80) errs.push({ field: "name", code: "required", message: "Enter the vendor's name." });
    if (!["hvac", "plumbing", "electrical", "cleaning", "garden", "pool", "pest", "appliance", "general", "other"].includes(input.serviceType)) errs.push({ field: "serviceType", code: "required", message: "Choose the service." });
    if (input.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email.trim())) errs.push({ field: "email", code: "invalid", message: "Enter an email address like name@example.com." });
    if (input.phone && !/^\+?[0-9 ()-]{7,20}$/.test(input.phone.trim())) errs.push({ field: "phone", code: "invalid", message: "Enter a phone number, like +1 415 555 0100." });
    if (!input.email?.trim() && !input.phone?.trim()) errs.push({ field: "phone", code: "contact_required", message: "Enter a phone number or an email." });
    if ((input.notes ?? "").length > 500) errs.push({ field: "notes", code: "length", message: "Keep notes under 500 characters." });
    if (errs.length) throw validation(errs);
    const db = opsDb();
    const fields = { name: input.name.trim(), serviceType: input.serviceType, contactName: input.contactName?.trim() || undefined, phone: input.phone?.trim() || undefined, email: input.email?.trim() || undefined, notes: input.notes?.trim() || undefined };
    if (vendorId) {
      const v = db.vendors.get(vendorId);
      if (!v || v.householdId !== w.h.id) throw notFound();
      if (v.version !== version) throw stale("This vendor");
      Object.assign(v, fields, { version: v.version + 1 });
      return vendorDto(v);
    }
    return once(`vn:${w.h.id}:${key}`, () => {
      const v: StoredVendor = { id: nextId("vn"), householdId: w.h.id, archived: false, version: 1, ...fields };
      db.vendors.set(v.id, v);
      return vendorDto(v);
    });
  },

  async setVendorArchived(session, householdId, vendorId, archived, version) {
    await delay();
    const w = maintWrite(session, householdId);
    const v = opsDb().vendors.get(vendorId);
    if (!v || v.householdId !== w.h.id) throw notFound();
    if (v.version !== version) throw stale("This vendor");
    if (archived && [...opsDb().schedules.values()].some((s) => s.active && s.assignee?.kind === "vendor" && s.assignee.id === v.id))
      throw conflict("vendor_in_use", `${v.name} is assigned to a maintenance schedule. Assign someone else first.`);
    v.archived = archived;
    v.version++;
    return vendorDto(v);
  },

  // ---- Rewards and bonuses ----
  async rewardsOverview(session, householdId) {
    await delay();
    const w = rewardsWho(session, householdId);
    const db = opsDb();
    const awards = [...db.awards.values()].filter((a) => a.householdId === w.h.id).sort((a, b) => b.at.localeCompare(a.at));
    const points = new Map<string, { points: number; awards: number }>();
    for (const a of awards) {
      const x = points.get(a.staffId) ?? { points: 0, awards: 0 };
      points.set(a.staffId, { points: x.points + a.points, awards: x.awards + 1 });
    }
    return {
      rules: [...db.rules.values()].filter((r) => r.householdId === w.h.id).map((r) => ruleDto(w, r)).sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name)),
      candidates: candidates(w),
      bonuses: [...db.bonuses.values()].filter((b) => b.householdId === w.h.id).map((b) => bonusDto(w, b)).sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending") || b.requestedOn.localeCompare(a.requestedOn)),
      points: [...points.entries()].map(([id, x]) => ({ staff: { id, name: staffName(id) }, ...x })).sort((a, b) => b.points - a.points),
      awards: awards.map(awardDto),
      staff: [...hcDb().staff.values()].filter((s) => s.householdId === w.h.id && !endedBefore(s, w.today) && s.status !== "invited").map(staffRef),
      canApprove: w.perms.includes("payroll.view") && w.features.includes("hc.payroll"),
    };
  },

  async saveRewardRule(session, householdId, ruleId, input, version, key) {
    await delay();
    const w = rewardsWho(session, householdId);
    const errs: { field: string; code: string; message: string }[] = [];
    if (!input.name.trim() || input.name.length > 60) errs.push({ field: "name", code: "required", message: "Name the reward (up to 60 characters)." });
    if (!["perfect_attendance", "tasks_completed", "custom"].includes(input.kind)) errs.push({ field: "kind", code: "required", message: "Choose what earns it." });
    if (input.kind === "tasks_completed" && !(Number.isInteger(input.threshold) && input.threshold! >= 1 && input.threshold! <= 500)) errs.push({ field: "threshold", code: "range", message: "Enter how many tasks (1 to 500)." });
    if (!Number.isInteger(input.periodDays) || input.periodDays < 7 || input.periodDays > 90) errs.push({ field: "periodDays", code: "range", message: "Use a window of 7 to 90 days." });
    if (!Number.isInteger(input.points) || input.points < 0 || input.points > 1000) errs.push({ field: "points", code: "range", message: "Use 0 to 1,000 points." });
    if (input.bonusMinor !== undefined && (!Number.isInteger(input.bonusMinor) || input.bonusMinor < 0 || input.bonusMinor > 10_000_000)) errs.push({ field: "bonusMinor", code: "min", message: "Enter a bonus of zero or more." });
    if (errs.length) throw validation(errs);
    const db = opsDb();
    const fields = { name: input.name.trim(), kind: input.kind, threshold: input.kind === "tasks_completed" ? input.threshold : undefined, periodDays: input.periodDays, points: input.points, bonusMinor: input.bonusMinor || undefined, active: input.active };
    if (ruleId) {
      const r = db.rules.get(ruleId);
      if (!r || r.householdId !== w.h.id) throw notFound();
      if (r.version !== version) throw stale("This reward");
      Object.assign(r, fields, { version: r.version + 1 });
      return ruleDto(w, r);
    }
    return once(`rr:${w.h.id}:${key}`, () => {
      const r: StoredRule = { id: nextId("rr"), householdId: w.h.id, version: 1, ...fields };
      db.rules.set(r.id, r);
      return ruleDto(w, r);
    });
  },

  async giveAward(session, householdId, input, key) {
    await delay();
    const w = rewardsWho(session, householdId);
    const db = opsDb();
    const r = db.rules.get(input.ruleId);
    if (!r || r.householdId !== w.h.id) throw bad("ruleId", "Choose a reward.");
    if (!r.active) throw conflict("rule_paused", "This reward is paused. Turn it on first.");
    const s = staffOf(w, input.staffId);
    if (endedBefore(s, w.today) || s.status === "invited") throw bad("staffId", "Choose someone who works for you now.");
    if ((input.note ?? "").length > 300) throw bad("note", "Keep the note under 300 characters.");
    return once(`aw:${w.h.id}:${key}`, () => {
      const a: StoredAward = { id: nextId("aw"), householdId: w.h.id, staffId: s.id, ruleId: r.id, points: r.points, note: input.note?.trim() || undefined, at: new Date().toISOString(), by: actor(w) };
      let bonus: StoredBonus | undefined;
      if (r.bonusMinor) {
        bonus = { id: nextId("bn"), householdId: w.h.id, staffId: s.id, minor: r.bonusMinor, reason: `${r.name}${a.note ? `: ${a.note}` : ""}`.slice(0, 160), ruleId: r.id, status: "pending", requestedBy: actor(w), requestedOn: w.today, version: 1 };
        db.bonuses.set(bonus.id, bonus);
        a.bonusId = bonus.id;
      }
      db.awards.set(a.id, a);
      // Recognition shows in the staff member's HomeConnect too (the same record the Lite Recognition screen lists).
      const rid = `rec_${a.id}`;
      hcDb().recognition.set(rid, { id: rid, staffId: s.personId ?? s.id, householdId: w.h.id, givenById: w.person.id, kind: r.kind === "custom" ? "above_and_beyond" : "milestone", message: a.note ? `${r.name}: ${a.note}` : `${r.name}. Thank you!`, createdAt: a.at });
      return { award: awardDto(a), bonus: bonus ? bonusDto(w, bonus) : undefined };
    });
  },

  async requestBonus(session, householdId, input, key) {
    await delay();
    const w = rewardsWho(session, householdId);
    const s = staffOf(w, input.staffId);
    const errs: { field: string; code: string; message: string }[] = [];
    if (endedBefore(s, w.today) || s.status === "invited") errs.push({ field: "staffId", code: "inactive", message: "Choose someone who works for you now." });
    if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0 || input.amountMinor > 10_000_000) errs.push({ field: "amountMinor", code: "min", message: "Enter an amount above zero." });
    if (!input.reason.trim() || input.reason.length > 160) errs.push({ field: "reason", code: "required", message: "Say what it's for (up to 160 characters)." });
    if (errs.length) throw validation(errs);
    return once(`bn:${w.h.id}:${key}`, () => {
      const b: StoredBonus = { id: nextId("bn"), householdId: w.h.id, staffId: s.id, minor: input.amountMinor, reason: input.reason.trim(), status: "pending", requestedBy: actor(w), requestedOn: w.today, version: 1 };
      opsDb().bonuses.set(b.id, b);
      return bonusDto(w, b);
    });
  },

  async decideBonus(session, householdId, bonusId, decision, reason, version) {
    await delay();
    const w = rewardsWho(session, householdId);
    if (!w.perms.includes("payroll.view")) throw forbidden("Approving a bonus changes someone's pay, so it needs the payroll permission. Ask the household owner.");
    feature(w, "hc.payroll", "Bonuses in payroll");
    const b = opsDb().bonuses.get(bonusId);
    if (!b || b.householdId !== w.h.id) throw notFound();
    if (b.version !== version) throw stale("This bonus");
    if (b.status !== "pending") throw conflict("already_decided", "This bonus has already been decided.");
    if (decision === "decline" && (reason ?? "").length > 200) throw bad("reason", "Keep the reason under 200 characters.");
    b.status = decision === "approve" ? "approved" : "declined";
    b.decidedBy = actor(w);
    b.decidedOn = w.today;
    b.declineReason = decision === "decline" ? reason?.trim() || undefined : undefined;
    if (b.status === "approved") b.periodId = openPeriodFor(w.h.id, w.today)?.id;
    b.version++;
    return bonusDto(w, b);
  },

  // ---- Household Assistant ----
  async householdAssistant(session, householdId) {
    await delay();
    const w = assistantWho(session, householdId);
    const c = context(w);
    return {
      suggestions: ["We have guests for dinner on Saturday", "What should we buy this week?", "Remind me about maintenance that’s due", "Make an evening checklist"],
      reminders: [...opsDb().reminders.values()].filter((r) => r.householdId === w.h.id).sort((a, b) => Number(a.done) - Number(b.done) || a.date.localeCompare(b.date)).map(({ householdId: _h, ...r }) => (void _h, r)),
      basedOn: { tasksToday: c.tasksToday, staffOnDuty: c.onDuty.length, lowItems: c.low.length, maintenanceDue: c.due.length },
    };
  },

  async askHouseholdAssistant(session, householdId, prompt, key) {
    await delay();
    const w = assistantWho(session, householdId);
    const text = prompt.trim();
    if (!text) throw bad("prompt", "Ask the assistant something.");
    if (text.length > 1000) throw bad("prompt", "Keep it under 1,000 characters.");
    return once(`ask:${w.h.id}:${key}`, () => {
      const p = text.toLowerCase();
      const base = `/homeconnect/${w.h.slug}`;
      // Hiring and staff schedules are the family's decisions: the assistant never proposes them.
      if (HIRE.test(p) || (SCHEDULE_CHANGE.test(p) && STAFF_WORDS.test(p)))
        return {
          id: nextId("ans"),
          prompt: text,
          text: HIRE.test(p)
            ? "I can’t hire, dismiss or invite staff. Those are your decisions. Search and hire step by step in Find staff, or invite or end employment yourself on the Staff page."
            : "I can’t change anyone’s working schedule. A family member who manages staff can do that on the staff member’s profile.",
          proposals: [],
          refusal: HIRE.test(p) ? { reason: "Needs your authorization", href: `${base}/hiring`, label: "Go to Find staff" } : { reason: "Needs your authorization", href: `${base}/staff`, label: "Go to Staff" },
        };
      const c = context(w);
      const proposals = proposalsFor(w, text);
      const lead = [
        `Today ${c.onDuty.length ? `${c.onDuty.length} staff are working` : "no staff are scheduled"}`,
        c.low.length ? `${c.low.length} pantry item${c.low.length === 1 ? " is" : "s are"} low` : "the pantry is stocked",
        c.due.length ? `${c.due.length} maintenance job${c.due.length === 1 ? " is" : "s are"} due` : "no maintenance is due",
      ].join(", ");
      return { id: nextId("ans"), prompt: text, text: `${lead}. Here’s what I suggest. Nothing happens until you confirm each one.`, proposals };
    });
  },

  async applyAssistantProposal(session, householdId, proposal, key) {
    await delay();
    const w = assistantWho(session, householdId);
    const db = opsDb();
    // Only what the assistant actually proposed to this household can be confirmed, and only once.
    const p = db.proposals.get(proposal.id);
    if (!p || p.householdId !== w.h.id) throw notFound();
    return once(`apply:${w.h.id}:${key}`, () => {
      if (p.applied) throw conflict("already_applied", "You’ve already confirmed this.");
      const base = `/homeconnect/${w.h.slug}`;
      let out: { result: string; href?: string };
      if (p.kind === "reminder") {
        const r: StoredReminder = { id: nextId("ar"), householdId: w.h.id, title: p.title, date: p.date ?? w.today, by: actor(w), done: false, version: 1 };
        db.reminders.set(r.id, r);
        out = { result: `Reminder set for ${r.date}` };
      } else if (p.kind === "shopping") {
        const approve = w.perms.includes("groceries.approve");
        let added = 0;
        for (const name of p.items) {
          if (openDuplicate(w.h.id, name)) continue;
          const g: StoredGrocery = {
            id: `gi_ai_${nextId("g")}`,
            householdId: w.h.id,
            name,
            quantity: 1,
            unit: "each",
            category: "other",
            priority: "normal",
            budgetLabel: "Weekly groceries",
            note: "Suggested by the Household Assistant",
            status: approve ? "approved" : "requested",
            requestedById: w.person.id,
            requestedAt: new Date().toISOString(),
            reviewedById: approve ? w.person.id : undefined,
            version: 1,
          };
          hcDb().groceries.set(g.id, g);
          added++;
        }
        out = { result: added ? `${added} item${added === 1 ? "" : "s"} ${approve ? "added to the approved list" : "requested for review"}` : "Everything is already on your list", href: `${base}/groceries` };
      } else {
        if (!w.perms.includes("tasks.manage")) throw forbidden("Your family role doesn't include managing tasks, so you can't add checklists.");
        const assigneeId = p.assignee?.id ?? w.person.id;
        const c: StoredChecklist = {
          id: `cl_ai_${nextId("c")}`,
          householdId: w.h.id,
          revisions: [{ from: w.today, title: p.title, items: p.items.map((label, i) => ({ id: `it${i + 1}`, label, required: false })), assigneeId, recurrence: { type: "one_time", startDate: p.date ?? w.today } }],
          createdById: w.person.id,
          version: 1,
        };
        hcDb().checklists.set(c.id, c);
        out = { result: `Checklist added${p.assignee ? ` for ${p.assignee.name}` : ""}`, href: `${base}/checklists` };
      }
      p.applied = true;
      return out;
    });
  },

  async setReminderDone(session, householdId, reminderId, done, version) {
    await delay();
    const w = assistantWho(session, householdId);
    const r = opsDb().reminders.get(reminderId);
    if (!r || r.householdId !== w.h.id) throw notFound();
    if (r.version !== version) throw stale("This reminder");
    r.done = done;
    r.version++;
    const { householdId: _h, ...out } = r;
    void _h;
    return out;
  },
};
