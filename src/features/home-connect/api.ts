import "server-only";
import { api, ApiError } from "@/lib/api";
import type { GroceryItemStatus, HouseRequestStatus } from "@/lib/api/domains/home-connect/types";
import type { Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

// Server Component loaders for HCL-01…10 and STF-01…06. Each returns a Result so pages render PermissionDenied /
// PlanGate / ErrorState from the problem (403 private household, 404 another household's id, 423 plan_locked).

async function result<T>(load: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

// ---- Household side ----

export async function getHcSummary(campId: string) {
  const s = await getSession();
  return result(() => api.hcSummary(s, campId));
}

export async function getHcPeople(campId: string) {
  const s = await getSession();
  return result(async () => (await api.hcPeople(s, campId)).items);
}

/** HCL-02: the profile, and for staff the change history. */
export async function getHcPerson(campId: string, personId: string) {
  const s = await getSession();
  return result(async () => {
    const profile = await api.hcPerson(s, campId, personId);
    const history = profile.kind === "staff" ? (await api.hcStaffHistory(s, campId, profile.person.id)).items : [];
    return { profile, history };
  });
}

export async function getHcCandidates(campId: string, q: string) {
  const s = await getSession();
  return result(async () => (q.trim().length >= 2 ? (await api.hcStaffCandidates(s, campId, q.trim())).items : []));
}

export type TaskQuery = { view: "today" | "upcoming" | "awaiting_verification" | "series" | "archived"; assigneeId?: string; recurrence?: string; propertyId?: string; page: number };

/** HCL-04: occurrences for the day views, series for the series and archived views, and the people for filters. */
export async function getHcTasks(campId: string, q: TaskQuery) {
  const s = await getSession();
  return result(async () => {
    const people = (await api.hcPeople(s, campId)).items;
    if (q.view === "series" || q.view === "archived") {
      const series = await api.hcTaskSeries(s, campId, { view: q.view, assigneeId: q.assigneeId, recurrence: q.recurrence, propertyId: q.propertyId, page: q.page, pageSize: 20 });
      return { people, occurrences: null, series };
    }
    const occ = await api.hcOccurrences(s, campId, { view: q.view, assigneeId: q.assigneeId, recurrence: q.recurrence, propertyId: q.propertyId });
    return { people, occurrences: occ.items, series: null };
  });
}

export async function getHcTask(campId: string, taskId: string, occurrenceId?: string) {
  const s = await getSession();
  return result(async () => {
    const [detail, people, templates] = await Promise.all([api.hcTask(s, campId, taskId, occurrenceId), api.hcPeople(s, campId), api.hcTemplates(s, campId, "active")]);
    return { detail, people: people.items, templates: templates.items };
  });
}

export async function getStaffTaskDetail(campId: string, taskId: string, occurrenceId?: string) {
  const s = await getSession();
  return result(() => api.staffTask(s, campId, taskId, occurrenceId));
}

/** HCL-06: checklists, templates, people and (with `?checklist=`) one checklist's run for the date. */
export async function getHcChecklists(campId: string, q: { status: "active" | "archived"; checklistId?: string; date?: string }) {
  const s = await getSession();
  return result(async () => {
    const [checklists, templates, archivedTemplates, people] = await Promise.all([
      api.hcChecklists(s, campId, q.status),
      api.hcTemplates(s, campId, "active"),
      api.hcTemplates(s, campId, "archived"),
      api.hcPeople(s, campId),
    ]);
    const open = q.checklistId ? await api.hcChecklist(s, campId, q.checklistId, q.date) : null;
    return { checklists: checklists.items, templates: templates.items, archivedTemplates: archivedTemplates.items, people: people.items, open };
  });
}

export type GroceryTab = "requests" | "lists" | "inventory" | "expenses";

/** HCL-07: the tab's data, people for shopper choice and (with `?list=`) one list. */
export async function getHcGroceries(campId: string, q: { tab: GroceryTab; status?: GroceryItemStatus; listStatus: "active" | "reconciled"; listId?: string; month?: string }) {
  const s = await getSession();
  return result(async () => {
    const [items, people] = await Promise.all([api.hcGroceryItems(s, campId, q.status ? { status: q.status } : undefined), api.hcPeople(s, campId)]);
    const lists = q.tab === "lists" ? (await api.hcLists(s, campId, q.listStatus)).items : [];
    const inventory = q.tab === "inventory" ? await result(async () => (await api.hcInventory(s, campId)).items) : null;
    // Contributors can't see inventory or expenses: the tab shows the server's reason instead of failing the page.
    const expenses = q.tab === "expenses" ? await result(() => api.hcExpenses(s, campId, q.month ?? "")) : null;
    const list = q.listId ? await api.hcList(s, campId, q.listId) : null;
    return { items: items.items, stores: items.stores, budgetLabels: items.budgetLabels, people: people.items, lists, inventory, expenses, list };
  });
}

export async function getHcMeals(campId: string, weekStart: string) {
  const s = await getSession();
  return result(() => api.hcMealPlan(s, campId, weekStart));
}

/** HCL-09: check-in log for the range, leave requests and people. */
export async function getHcAttendance(campId: string, q: { from: string; to: string; staffId?: string; page: number; leave: "pending" | "decided" }) {
  const s = await getSession();
  return result(async () => {
    const [log, leave, people] = await Promise.all([
      api.hcAttendance(s, campId, { from: q.from, to: q.to, staffId: q.staffId, page: q.page, pageSize: 20 }),
      api.hcLeaveRequests(s, campId, q.leave),
      api.hcPeople(s, campId),
    ]);
    return { log, leave: leave.items, people: people.items };
  });
}

export async function getHcLeaveImpact(campId: string, leaveId: string) {
  const s = await getSession();
  return result(() => api.hcLeaveImpact(s, campId, leaveId));
}

export async function getHcRecognition(campId: string, staffId?: string) {
  const s = await getSession();
  return result(async () => {
    const [items, people] = await Promise.all([api.hcRecognition(s, campId, staffId), api.hcPeople(s, campId)]);
    return { items: items.items, people: people.items };
  });
}

export async function getHcHouseRequests(campId: string, status: HouseRequestStatus | "all") {
  const s = await getSession();
  return result(async () => {
    const [items, people] = await Promise.all([api.hcHouseRequests(s, campId, status), api.hcPeople(s, campId)]);
    return { items: items.items, people: people.items };
  });
}

// ---- Staff side ----

export async function getStaffEmployers(campId: string) {
  const s = await getSession();
  return result(async () => (await api.staffEmployers(s, campId)).items);
}

export async function getStaffHome(campId: string, householdId: string) {
  const s = await getSession();
  return result(async () => {
    const [workspace, recognition] = await Promise.all([api.staffWorkspace(s, campId, householdId), api.staffRecognition(s, campId, householdId)]);
    return { workspace, recognition: recognition.items.slice(0, 3) };
  });
}

export async function getStaffCalendar(campId: string, q: { from: string; to: string; householdId?: string }) {
  const s = await getSession();
  return result(async () => (await api.staffCalendar(s, campId, q)).items);
}

export async function getStaffGroceries(campId: string, householdId: string, listId?: string) {
  const s = await getSession();
  return result(async () => {
    const groceries = await api.staffGroceries(s, campId, householdId);
    const list = listId ? await api.staffList(s, campId, listId) : null;
    return { groceries, list };
  });
}

export async function getStaffLeave(campId: string, householdId: string) {
  const s = await getSession();
  return result(async () => (await api.staffLeave(s, campId, householdId)).items);
}

export async function getStaffTasks(campId: string, householdId: string, view: "today" | "upcoming" | "done") {
  const s = await getSession();
  return result(async () => (await api.staffTasks(s, campId, householdId, view)).items);
}

export async function getStaffMeals(campId: string, householdId: string, weekStart: string) {
  const s = await getSession();
  return result(() => api.staffMealPlan(s, campId, weekStart, householdId));
}

export async function getStaffRecognition(campId: string, householdId?: string) {
  const s = await getSession();
  return result(async () => (await api.staffRecognition(s, campId, householdId)).items);
}

export async function getHcTemplates(campId: string) {
  const s = await getSession();
  return result(async () => (await api.hcTemplates(s, campId, "active")).items);
}

// ---- Full HomeConnect (M3 Batch 2). `campId` is the standalone scope "hh:<householdId>". ----

export async function getHcGroceryBudgets(campId: string, month: string) {
  const s = await getSession();
  return result(() => api.hcGroceryBudgets(s, campId, month));
}
export async function getHcRecurringOrders(campId: string) {
  const s = await getSession();
  return result(async () => (await api.hcRecurringOrders(s, campId)).items);
}
export async function getHcNutrition(campId: string) {
  const s = await getSession();
  return result(async () => (await api.hcNutrition(s, campId)).items);
}
/** AI ideas load on their own: a plan without AI gets 423 and the planner still works. */
export async function getHcMealSuggestions(campId: string, weekStart: string) {
  const s = await getSession();
  return result(() => api.hcMealSuggestions(s, campId, weekStart));
}
export async function getHcTimesheet(campId: string, q: { from: string; to: string; staffId?: string }) {
  const s = await getSession();
  return result(async () => {
    const [sheet, people] = await Promise.all([api.hcTimesheet(s, campId, q), api.hcPeople(s, campId)]);
    return { sheet, people: people.items };
  });
}
export async function getHcLeaveBalances(campId: string, year: number) {
  const s = await getSession();
  return result(async () => {
    const [balances, pending, people] = await Promise.all([api.hcLeaveBalances(s, campId, year), api.hcLeaveRequests(s, campId, "pending"), api.hcPeople(s, campId)]);
    return { balances: balances.items, pending: pending.items, people: people.items };
  });
}
