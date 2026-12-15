// HomeConnect store builder: turns the plain records in src/demo-data/home-connect.ts into dated, mutable records
// relative to "now" in each camp's time zone. The domain mock (src/lib/api/domains/home-connect/mock*.ts) reads and
// writes this state. Task occurrences and checklist runs are generated from their series on read; only the
// occurrences and runs someone has touched are stored.

import "server-only";
import {
  hcAttendance,
  hcChecklists,
  hcGroceries,
  hcHouseRequests,
  hcInventory,
  hcLeave,
  hcLists,
  hcMeals,
  hcMembers,
  hcOccurrenceState,
  hcRecognition,
  hcStaff,
  hcSuggestions,
  hcTasks,
  hcTemplates,
  type SeedHcRecurrence,
} from "@/demo-data/home-connect";
import { camps, households } from "@/demo-data/people";
import {
  seedHouseholds,
  seedHouseholdStaff,
  standaloneAttendance,
  standaloneChecklists,
  standaloneGroceries,
  standaloneInventory,
  standaloneLeave,
  standaloneLists,
  standaloneMeals,
  standaloneOccurrenceState,
  standaloneTasks,
  standaloneTemplates,
} from "@/demo-data/households";
import { people } from "@/demo-data/people";
import { standalone } from "../standalone";
import { addDays, weekStart } from "@/components/shared/data/calendar-utils";
import type {
  AttendanceRecord,
  AuditEntry,
  ChecklistItemDef,
  Employment,
  GroceryItem,
  HouseRequest,
  InventoryEntry,
  LeaveRequest,
  LeaveRule,
  ListStatus,
  LoginState,
  MealEntry,
  Money,
  PaidBy,
  PurchaseState,
  Receipt,
  Recognition,
  Recurrence,
  ScheduleDay,
  StaffStatus,
  TimelineStage,
  AssistantSuggestion,
} from "@/lib/api/domains/home-connect/types";
import { localDateInZone, zonedToUtc } from "@/lib/format/date";

export const WEEK_STARTS_ON = 1;

const campOfHousehold = (householdId: string) => households.find((h) => h.id === householdId)?.campId;
/** Standalone households (M3) keep their own time zone and currency; camp households use the camp's. */
const ownHousehold = (householdId: string) => (campOfHousehold(householdId) ? undefined : seedHouseholds.find((h) => h.id === householdId && !h.campId));
export const hcTz = (householdId: string) =>
  ownHousehold(householdId)?.timeZone ?? standalone()?.tz(householdId) ?? camps.find((c) => c.id === (campOfHousehold(householdId) ?? "camp_alder"))?.timeZone ?? "Asia/Dubai";
export const hcCurrency = (householdId: string) =>
  ownHousehold(householdId)?.currency ?? standalone()?.currency(householdId) ?? camps.find((c) => c.id === (campOfHousehold(householdId) ?? "camp_alder"))?.currency ?? "AED";
export const hcToday = (householdId: string, now = Date.now()) => localDateInZone(new Date(now), hcTz(householdId));
export const hcAt = (householdId: string, date: string, time: string) => zonedToUtc(date, time, hcTz(householdId));
export const hcWeekStart = (date: string) => weekStart(date, WEEK_STARTS_ON);

export type StoredStaff = {
  id: string;
  householdId: string;
  personId?: string;
  /** M3 Batch 4: the account that signs in to the standalone Staff workspace as this staff record. */
  accountId?: string;
  name: string;
  status: StaffStatus;
  login: LoginState;
  invite?: { name: string; email?: string; phone?: string };
  employment: Employment;
  schedule: ScheduleDay[];
  history: AuditEntry[];
  lastInviteAt?: string;
  version: number;
};
export type StoredTask = {
  id: string;
  householdId: string;
  title: string;
  details?: string;
  assigneeId: string;
  recurrence: Recurrence;
  leaveRule?: LeaveRule;
  requiresVerification: boolean;
  checklistTemplateId?: string;
  /** M3: the property the task belongs to (standalone households with properties). */
  propertyId?: string;
  createdById: string;
  createdAt: string;
  archivedAt?: string;
  version: number;
};
export type Tick = { done: boolean; at: string; by: string };
export type OccState = {
  status?: "in_progress" | "awaiting_verification" | "completed" | "verified" | "skipped";
  assigneeId?: string;
  title?: string;
  details?: string;
  dueTime?: string;
  timeline: { stage: TimelineStage; actor?: string; at: string; note?: string }[];
  ticks: Record<string, Tick>;
  version: number;
};
export type StoredChecklist = {
  id: string;
  householdId: string;
  /** Each edit adds a revision from a date on, so past runs never change. */
  revisions: { from: string; title: string; items: ChecklistItemDef[]; assigneeId: string; recurrence: Recurrence; leaveRule?: LeaveRule }[];
  fromTemplateId?: string;
  createdById: string;
  archivedAt?: string;
  version: number;
};
export type StoredTemplate = { id: string; householdId?: string; title: string; items: { label: string; required: boolean }[]; archivedAt?: string; version: number };
export type StoredGrocery = Omit<GroceryItem, "requestedBy" | "reviewedBy"> & { householdId: string; requestedById: string; reviewedById?: string };
export type StoredList = {
  id: string;
  householdId: string;
  title: string;
  shopperId: string;
  store?: string;
  dueDate: string;
  budget?: Money;
  status: ListStatus;
  itemIds: string[];
  purchases: Record<string, { state: PurchaseState; actualCost?: Money; at: string; by: string }>;
  receipts: (Receipt & { uploadIds: string[] })[];
  expenseId?: string;
  createdAt: string;
  version: number;
};
export type StoredExpense = { id: string; householdId: string; date: string; store?: string; listId: string; listTitle: string; paidBy: PaidBy; amount: Money };
export type StoredMealPlan = { householdId: string; weekStart: string; entries: MealEntry[]; updatedBy?: string; updatedAt?: string; version: number };
export type StoredAttendance = Omit<AttendanceRecord, "staff" | "scheduled" | "status"> & { staffId: string; householdId: string };
export type StoredLeave = Omit<LeaveRequest, "staff" | "houseNumber"> & { staffId: string; householdId: string };
export type StoredRecognition = Omit<Recognition, "staff" | "givenBy" | "houseNumber"> & { staffId: string; householdId: string; givenById: string };
export type StoredHouseRequest = Omit<HouseRequest, "assignee" | "reportedBy"> & { householdId: string; assigneeId?: string; reportedById: string };
export type StoredSuggestion = AssistantSuggestion & { householdId: string; state: "open" | "accepted" | "dismissed" };

export const occId = (taskId: string, date: string) => `${taskId}~${date}`;
export const runKey = (checklistId: string, date: string) => `${checklistId}~${date}`;

function recurrenceOf(r: SeedHcRecurrence, today: string): Recurrence {
  return {
    type: r.type,
    weekdays: r.weekdays,
    interval: r.interval,
    unit: r.unit,
    startDate: addDays(today, r.startD),
    endDate: r.endD !== undefined ? addDays(today, r.endD) : undefined,
    count: r.count,
    dueTime: r.dueTime,
    skipDates: r.skipD?.map((d) => addDays(today, d)),
  };
}

/** Builds every staff, task and record list: the camp Lite seed plus the standalone households (M3). */
const nameOf = (id?: string) => (id ? (people.find((p) => p.id === id)?.name ?? "Household member") : undefined);

export function buildHomeConnectStore() {
  const now = Date.now();
  const allTasks = [...hcTasks, ...standaloneTasks];
  const allTemplates = [...hcTemplates, ...standaloneTemplates];
  const allChecklists = [...hcChecklists, ...standaloneChecklists];
  const allGroceries = [...hcGroceries, ...standaloneGroceries];
  const allLists = [...hcLists, ...standaloneLists];
  const allInventory: (typeof standaloneInventory)[number][] = [...hcInventory, ...standaloneInventory];
  const allMeals = [...hcMeals, ...standaloneMeals];
  const allLeave = [...hcLeave, ...standaloneLeave];
  const allOccurrenceState = [...hcOccurrenceState, ...standaloneOccurrenceState];
  const iso = (householdId: string, d: number, time = "09:00") => hcAt(householdId, addDays(hcToday(householdId, now), d), time);

  const members = new Map<string, { householdId: string; personId: string; role: "manager" | "contributor"; version: number }>();
  for (const m of hcMembers) members.set(`${m.householdId}~${m.personId}`, { ...m, version: 1 });

  const staff = new Map<string, StoredStaff>();
  for (const s of hcStaff) {
    const today = hcToday(s.householdId, now);
    const login: LoginState =
      s.status === "invited"
        ? { state: "invited", via: s.invite?.via, invitedAt: iso(s.householdId, s.invite?.sentD ?? 0, "10:00") }
        : s.personId
          ? { state: "active", lastSignInAt: s.lastSignInD !== undefined ? iso(s.householdId, s.lastSignInD, "07:45") : undefined }
          : { state: "not_invited" };
    const history: AuditEntry[] = [{ id: `${s.id}_h1`, at: iso(s.householdId, s.startD - 3, "11:00"), actor: "Noor Haddad", action: s.status === "invited" ? "Invitation sent" : "Staff added", detail: `Started as ${s.jobTitle ?? s.jobRole}` }];
    if (s.id === "stf_rosa_214") history.push({ id: `${s.id}_h2`, at: iso(s.householdId, -5, "18:00"), actor: "Noor Haddad", action: "Check-in corrected", detail: "Check-in changed to 07:55: Rosa arrived early; the app was offline." });
    if (s.id === "stf_maribel_214") history.push({ id: `${s.id}_h2`, at: iso(s.householdId, -8, "12:00"), actor: "Noor Haddad", action: "Leave approved", detail: "Annual leave, today and tomorrow" });
    if (s.endD !== undefined) history.push({ id: `${s.id}_h3`, at: iso(s.householdId, s.endD - 7, "12:00"), actor: "Noor Haddad", action: "Employment ended", detail: s.endReason });
    staff.set(s.id, {
      id: s.id,
      householdId: s.householdId,
      personId: s.personId,
      name: s.name,
      status: s.status,
      login,
      invite: s.status === "invited" ? { name: s.name } : undefined,
      employment: {
        jobRole: s.jobRole,
        jobTitle: s.jobTitle,
        employmentType: s.employmentType,
        startDate: addDays(today, s.startD),
        endDate: s.endD !== undefined ? addDays(today, s.endD) : undefined,
        endReason: s.endReason,
        pay: s.pay ? { amount: { amountMinor: s.pay.amountMinor, currency: hcCurrency(s.householdId) }, frequency: s.pay.frequency } : undefined,
        permissions: s.permissions,
      },
      schedule: s.schedule,
      history: history.sort((a, b) => b.at.localeCompare(a.at)),
      version: 1,
    });
  }

  // Standalone staff (M3) have no CollabMint account: they're referred to by staff id. "On leave" comes from leave
  // records, so a seed "on_leave" status is stored as active.
  for (const s of seedHouseholdStaff) {
    const today = hcToday(s.householdId, now);
    const owner = ({ hhs_varga: "Petra Varga", hhs_osei: "Ama Osei" } as Record<string, string>)[s.householdId] ?? "Adjoa Asante";
    staff.set(s.id, {
      id: s.id,
      householdId: s.householdId,
      accountId: s.account,
      name: s.name,
      status: s.status === "on_leave" ? "active" : s.status,
      login:
        s.status === "invited"
          ? { state: "invited", via: s.email ? "email" : "phone", invitedAt: iso(s.householdId, -1, "10:00") }
          : s.login === "active"
            ? { state: "active", via: s.email ? "email" : "phone", invitedAt: iso(s.householdId, s.startD, "10:00"), lastSignInAt: iso(s.householdId, -1, "07:52") }
            : { state: "not_invited" },
      invite: s.status === "invited" || s.login ? { name: s.name, email: s.email, phone: s.phone } : undefined,
      employment: {
        jobRole: s.jobRole,
        jobTitle: s.jobTitle,
        employmentType: s.employmentType,
        startDate: addDays(today, s.startD),
        endDate: s.endD !== undefined ? addDays(today, s.endD) : undefined,
        endReason: s.endReason,
        pay: s.payMonthlyMinor ? { amount: { amountMinor: s.payMonthlyMinor, currency: hcCurrency(s.householdId) }, frequency: "monthly" } : undefined,
        permissions: s.jobRole === "cook" || s.jobRole === "housekeeper" ? ["request_groceries", "shop", "view_meal_plan"] : [],
      },
      schedule: s.schedule,
      history: [{ id: `${s.id}_h1`, at: iso(s.householdId, s.startD - 3, "11:00"), actor: owner, action: s.status === "invited" ? "Invitation sent" : "Staff added", detail: `Started as ${s.jobTitle ?? s.jobRole}` }],
      version: 1,
    });
  }

  const tasks = new Map<string, StoredTask>();
  for (const t of allTasks) {
    const today = hcToday(t.householdId, now);
    tasks.set(t.id, {
      id: t.id,
      householdId: t.householdId,
      title: t.title,
      details: t.details,
      assigneeId: t.assigneeId,
      recurrence: recurrenceOf(t.recurrence, today),
      leaveRule: t.leaveRule,
      requiresVerification: t.requiresVerification,
      checklistTemplateId: t.checklistTemplateId,
      propertyId: "propertyId" in t ? (t.propertyId as string) : undefined,
      createdById: t.createdById,
      createdAt: iso(t.householdId, t.createdD, "08:00"),
      archivedAt: t.archivedD !== undefined ? iso(t.householdId, t.archivedD, "12:00") : undefined,
      version: 1,
    });
  }

  const templates = new Map<string, StoredTemplate>();
  for (const t of allTemplates) templates.set(t.id, { id: t.id, householdId: t.householdId, title: t.title, items: t.items, archivedAt: t.archivedD !== undefined ? iso(t.householdId ?? "hh_214", t.archivedD) : undefined, version: 1 });

  const occStates = new Map<string, OccState>();
  for (const o of allOccurrenceState) {
    const t = tasks.get(o.taskId)!;
    const date = addDays(hcToday(t.householdId, now), o.d);
    const at = (time: string) => hcAt(t.householdId, date, time);
    const by = o.byId;
    const timeline: OccState["timeline"] = [];
    if (o.status === "skipped") timeline.push({ stage: "skipped", actor: by, at: at("07:30"), note: o.note });
    else {
      timeline.push({ stage: "started", actor: by, at: at(o.atTime ?? "09:00") });
      if ("sentBack" in o && o.sentBack) {
        timeline.push({ stage: "completed", actor: by, at: at("09:20") });
        timeline.push({ stage: "sent_back", actor: "u_noor", at: at("09:30"), note: "Please wipe the hob as well." });
      }
      if (o.status !== "in_progress") timeline.push({ stage: "completed", actor: by, at: at(o.atTime ?? "09:30") });
      if (o.status === "verified") timeline.push({ stage: "verified", actor: t.householdId === "hh_e11" ? "u_ingrid" : t.householdId === "hhs_asante" ? "u_adjoa" : "u_noor", at: at("19:00") });
    }
    const ticks: Record<string, Tick> = {};
    const tpl = t.checklistTemplateId ? templates.get(t.checklistTemplateId) : undefined;
    if (tpl) for (const i of o.ticks ?? []) ticks[`i${i}`] = { done: true, at: at("10:15"), by: by ?? t.assigneeId };
    occStates.set(occId(t.id, date), { status: o.status, timeline, ticks, version: 1 });
  }

  const checklists = new Map<string, StoredChecklist>();
  const runTicks = new Map<string, Record<string, Tick>>();
  for (const c of allChecklists) {
    const today = hcToday(c.householdId, now);
    const recurrence = recurrenceOf(c.recurrence, today);
    checklists.set(c.id, {
      id: c.id,
      householdId: c.householdId,
      revisions: [{ from: recurrence.startDate, title: c.title, items: c.items.map((x, i) => ({ id: `${c.id}_i${i}`, ...x })), assigneeId: c.assigneeId, recurrence, leaveRule: c.leaveRule }],
      fromTemplateId: c.fromTemplateId,
      createdById: c.createdById,
      archivedAt: c.archivedD !== undefined ? iso(c.householdId, c.archivedD) : undefined,
      version: 1,
    });
    if (c.tickedToday?.length) {
      const ticks: Record<string, Tick> = {};
      c.tickedToday.forEach((i, n) => (ticks[`${c.id}_i${i}`] = { done: true, at: iso(c.householdId, 0, `08:${String(10 + n * 7).padStart(2, "0")}`), by: c.assigneeId }));
      runTicks.set(runKey(c.id, today), ticks);
    }
  }

  const groceries = new Map<string, StoredGrocery>();
  const lists = new Map<string, StoredList>();
  for (const l of allLists) {
    const cur = hcCurrency(l.householdId);
    lists.set(l.id, {
      id: l.id,
      householdId: l.householdId,
      title: l.title,
      shopperId: l.shopperId,
      store: l.store,
      dueDate: addDays(hcToday(l.householdId, now), l.dueD),
      budget: l.budgetMinor ? { amountMinor: l.budgetMinor, currency: cur } : undefined,
      status: l.status,
      itemIds: [],
      purchases: {},
      receipts: l.receipt
        ? [
            {
              id: `rc_${l.id}`,
              uploadIds: [],
              files: [{ url: "/mock/receipts/grocery-receipt.svg", contentType: "image/svg+xml", name: l.receipt.fileName }],
              totalPaid: { amountMinor: l.receipt.totalMinor, currency: cur },
              purchasedAt: addDays(hcToday(l.householdId, now), l.receipt.purchasedD),
            },
          ]
        : [],
      createdAt: iso(l.householdId, l.dueD - 1, "12:00"),
      version: 1,
    });
  }
  for (const g of allGroceries) {
    const cur = hcCurrency(g.householdId);
    const today = hcToday(g.householdId, now);
    const mealDate = g.meal ? addDays(today, g.meal.d) : undefined;
    groceries.set(g.id, {
      id: g.id,
      householdId: g.householdId,
      name: g.name,
      quantity: g.quantity,
      unit: g.unit,
      store: g.store,
      category: g.category,
      priority: g.priority,
      budgetLabel: g.budgetLabel,
      estimatedCost: g.estimatedMinor !== undefined ? { amountMinor: g.estimatedMinor, currency: cur } : undefined,
      mealEntry: g.meal && mealDate ? { weekStart: hcWeekStart(mealDate), date: mealDate, meal: g.meal.meal, title: g.meal.title } : undefined,
      note: g.note,
      status: g.status === "not_available" || (g.status === "purchased" && g.listId) ? "on_list" : g.status,
      requestedById: g.requestedById,
      requestedAt: iso(g.householdId, g.requestedD, "09:30"),
      reviewedById: g.reviewedById,
      rejectReason: g.rejectReason,
      listId: g.listId,
      version: 1,
    });
    if (g.listId) {
      const list = lists.get(g.listId)!;
      list.itemIds.push(g.id);
      if (g.status === "purchased" || g.status === "not_available") {
        list.purchases[g.id] = { state: g.status === "purchased" ? "purchased" : "not_available", actualCost: g.actualMinor !== undefined ? { amountMinor: g.actualMinor, currency: cur } : undefined, at: iso(g.householdId, -1, "11:00"), by: list.shopperId };
        if (list.status === "reconciled" || list.status === "receipt_attached" || list.status === "purchased") {
          const item = groceries.get(g.id)!;
          item.status = g.status === "purchased" ? "purchased" : "approved";
          // Not bought on a finished list: back to Approved for the next list (the list keeps it as history).
          if (g.status !== "purchased") item.listId = undefined;
        }
      }
    }
  }

  const expenses = new Map<string, StoredExpense>();
  for (const l of allLists)
    if (l.expense) {
      const id = `exp_${l.id}`;
      expenses.set(id, { id, householdId: l.householdId, date: addDays(hcToday(l.householdId, now), l.expense.d), store: l.store, listId: l.id, listTitle: l.title, paidBy: l.expense.paidBy, amount: { amountMinor: l.expense.amountMinor, currency: hcCurrency(l.householdId) } });
      lists.get(l.id)!.expenseId = id;
    }

  const inventory = new Map<string, InventoryEntry & { householdId: string }>();
  for (const i of allInventory)
    inventory.set(i.id, { id: i.id, householdId: i.householdId, name: i.name, quantity: i.quantity, unit: i.unit, location: i.location, lowAt: i.lowAt, lastPurchasedAt: i.lastD !== undefined ? iso(i.householdId, i.lastD, "12:00") : undefined, version: 1 });

  const meals = new Map<string, StoredMealPlan>();
  let mealSeq = 0;
  for (const m of allMeals) {
    const date = addDays(hcToday(m.householdId, now), m.d);
    const ws = hcWeekStart(date);
    const key = `${m.householdId}~${ws}`;
    const plan = meals.get(key) ?? { householdId: m.householdId, weekStart: ws, entries: [], updatedBy: m.householdId === "hhs_asante" ? "Adjoa Asante" : "Noor Haddad", updatedAt: iso(m.householdId, -2, "20:15"), version: 1 };
    plan.entries.push({ id: `me_${++mealSeq}`, date, meal: m.meal, title: m.title, servings: m.servings, notes: m.notes, groceryRequested: Boolean(m.groceryRequested), ingredients: m.ingredients });
    meals.set(key, plan);
  }

  const attendance = new Map<string, StoredAttendance>();
  const workedDays = standaloneAttendance.filter((a) => {
    const s = staff.get(a.staffId)!;
    const date = addDays(hcToday(s.householdId, now), a.d);
    const wd = (["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const)[new Date(`${date}T12:00:00Z`).getUTCDay()];
    return s.schedule.some((x) => x.weekday === wd);
  });
  [...hcAttendance, ...workedDays].forEach((a, n) => {
    const s = staff.get(a.staffId)!;
    const date = addDays(hcToday(s.householdId, now), a.d);
    const at = (t?: string) => (t ? hcAt(s.householdId, date, t) : undefined);
    const shift = (t: string | undefined, min: number) => (t ? new Date(new Date(t).getTime() + min * 60_000).toISOString() : undefined);
    const id = `att_${n + 1}`;
    const rec: StoredAttendance = {
      id,
      staffId: s.id,
      householdId: s.householdId,
      date,
      checkInAt: at(a.inTime),
      checkOutAt: at(a.outTime),
      clientCheckInAt: a.offlineMinutes ? shift(at(a.inTime), -a.offlineMinutes) : at(a.inTime),
      clientCheckOutAt: at(a.outTime),
      note: a.note,
      corrections: [],
      version: 1,
    };
    if (a.corrected) {
      const after = { checkInAt: at(a.corrected.inTime) ?? rec.checkInAt, checkOutAt: at(a.corrected.outTime) ?? rec.checkOutAt };
      rec.corrections.push({ by: nameOf(a.corrected.byId) ?? "Noor Haddad", at: hcAt(s.householdId, date, "18:00"), before: { checkInAt: rec.checkInAt, checkOutAt: rec.checkOutAt }, after, reason: a.corrected.reason });
      rec.checkInAt = after.checkInAt;
      rec.checkOutAt = after.checkOutAt;
    }
    attendance.set(id, rec);
  });

  const leave = new Map<string, StoredLeave>();
  for (const l of allLeave) {
    const s = staff.get(l.staffId)!;
    const today = hcToday(s.householdId, now);
    leave.set(l.id, {
      id: l.id,
      staffId: s.id,
      householdId: s.householdId,
      type: l.type,
      startDate: addDays(today, l.startD),
      endDate: addDays(today, l.endD),
      partOfDay: l.partOfDay,
      reason: l.reason,
      status: l.status,
      createdAt: iso(s.householdId, l.createdD, "19:00"),
      decidedBy: nameOf(l.decidedById),
      decidedAt: l.decidedD !== undefined ? iso(s.householdId, l.decidedD, "20:00") : undefined,
      decisionReason: l.decisionReason,
      version: 1,
    });
  }

  const recognition = new Map<string, StoredRecognition>();
  for (const r of hcRecognition) {
    const s = staff.get(r.staffId)!;
    recognition.set(r.id, { id: r.id, staffId: s.id, householdId: s.householdId, kind: r.kind, message: r.message, givenById: r.givenById, createdAt: iso(s.householdId, r.d, "19:30") });
  }

  const houseRequests = new Map<string, StoredHouseRequest>();
  for (const h of hcHouseRequests)
    houseRequests.set(h.id, {
      id: h.id,
      householdId: h.householdId,
      title: h.title,
      details: h.details,
      area: h.area,
      priority: h.priority,
      status: h.status,
      assigneeId: h.assigneeId,
      reportedById: h.reportedById,
      createdAt: iso(h.householdId, h.d, "10:00"),
      updatedAt: iso(h.householdId, h.notes?.at(-1)?.d ?? h.d, "12:00"),
      notes: (h.notes ?? []).map((n, i) => ({ id: `${h.id}_n${i}`, by: n.byId, at: iso(h.householdId, n.d, "12:00"), text: n.text })),
      version: 1,
    });

  const suggestions = new Map<string, StoredSuggestion>();
  for (const s of hcSuggestions) suggestions.set(s.id, { ...s, state: "open" });

  return {
    seq: 1000,
    members,
    staff,
    tasks,
    occStates,
    templates,
    checklists,
    runTicks,
    groceries,
    lists,
    expenses,
    inventory,
    meals,
    attendance,
    leave,
    recognition,
    houseRequests,
    suggestions,
    idempotency: new Map<string, unknown>(),
  };
}
export type HomeConnectStore = ReturnType<typeof buildHomeConnectStore>;
