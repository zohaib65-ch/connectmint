import "server-only";
import { get, request } from "../../http/core";
import type { HomeConnectApi } from "./contract";
import type { Occurrence, StaffProfile, TaskSeries } from "./types";

function qs(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== "" && value !== false) sp.set(key, String(value));
  const s = sp.toString();
  return s ? `?${s}` : "";
}

const e = encodeURIComponent;
const etag = (v: number) => `W/"${v}"`;
/** A standalone household (M3) is addressed as "hh:<householdId>" and lives under /households. */
const h = (campId: string) => (campId.startsWith("hh:") ? `/households/${e(campId.slice(3))}/home-connect` : `/camps/${campId}/home-connect`);
const m = (campId: string) => `/camps/${campId}/staff/me`;
const send = <T>(s: Parameters<typeof get>[0], method: string, path: string, body?: unknown, ifMatch?: number, key?: string) =>
  request<T>(s, method, path, body ?? {}, ifMatch !== undefined ? etag(ifMatch) : undefined, key).then((r) => r.data);
const occ = (c: string, t: string, o: string) => `${h(c)}/tasks/${e(t)}/occurrences/${e(o)}`;

export const homeConnectHttp: HomeConnectApi = {
  hcSummary: (s, c) => get(s, `${h(c)}/summary`),
  hcPeople: (s, c, q = {}) => get(s, `${h(c)}/people${qs(q)}`),
  hcPerson: (s, c, id) => get(s, `${h(c)}/people/${e(id)}`),
  hcStaffHistory: (s, c, id) => get(s, `${h(c)}/staff/${e(id)}/history`),
  hcUpdateMemberRole: (s, c, id, role, v) => send(s, "PATCH", `${h(c)}/members/${e(id)}`, { homeConnectRole: role }, v),
  hcStaffCandidates: (s, c, q) => get(s, `${h(c)}/staff/candidates${qs({ q })}`),
  hcAddStaff: (s, c, input, key) => send(s, "POST", `${h(c)}/staff`, input, undefined, key),
  hcUpdateEmployment: (s, c, id, employment, v) => send(s, "PATCH", `${h(c)}/staff/${e(id)}`, { employment }, v),
  hcUpdateSchedule: (s, c, id, days, v) =>
    send<{ schedule: { days: unknown[] }; outsideHours: never[] }>(s, "PUT", `${h(c)}/staff/${e(id)}/schedule`, { days }, v).then(async (r) => ({
      profile: await get<StaffProfile>(s, `${h(c)}/people/${e(id)}`),
      outsideHours: r.outsideHours,
    })),
  hcEndEmployment: (s, c, id, input, key) => send(s, "POST", `${h(c)}/staff/${e(id)}/end-employment`, input, undefined, key),
  hcResendInvitation: (s, c, id) => send(s, "POST", `${h(c)}/staff/${e(id)}/invitation/resend`),

  hcOccurrences: (s, c, q) => get<{ items: Occurrence[] }>(s, `${h(c)}/tasks${qs({ view: q.view, assigneeId: q.assigneeId, status: q.status, recurrence: q.recurrence, propertyId: q.propertyId })}`),
  hcTaskSeries: (s, c, q) =>
    get<{ items: TaskSeries[]; total: number }>(s, `${h(c)}/tasks${qs({ view: q.view, assigneeId: q.assigneeId, recurrence: q.recurrence, propertyId: q.propertyId, page: q.page, limit: q.pageSize })}`).then((r) => ({
      items: r.items,
      total: r.total,
      page: q.page ?? 1,
      pageSize: q.pageSize ?? 20,
    })),
  hcCreateTask: (s, c, input, key) => send(s, "POST", `${h(c)}/tasks`, input, undefined, key),
  hcTask: (s, c, id, o) => get(s, `${h(c)}/tasks/${e(id)}${qs({ occurrence: o })}`),
  hcUpdateTask: (s, c, id, patch, v) => send(s, "PATCH", `${h(c)}/tasks/${e(id)}`, patch, v),
  hcTransition: (s, c, t, o, input, key) => send(s, "POST", `${occ(c, t, o)}/transitions`, input, undefined, key),
  hcTickTaskItem: (s, c, t, o, item, input, key) => send(s, "PUT", `${occ(c, t, o)}/items/${e(item)}`, input, undefined, key),
  hcReassign: (s, c, t, o, input, key) => send(s, "POST", `${occ(c, t, o)}/reassign`, input, undefined, key),
  hcArchiveTask: (s, c, id, key) => send(s, "POST", `${h(c)}/tasks/${e(id)}/archive`, {}, undefined, key),
  hcRestoreTask: (s, c, id, key) => send(s, "POST", `${h(c)}/tasks/${e(id)}/restore`, {}, undefined, key),

  hcChecklists: (s, c, status) => get(s, `${h(c)}/checklists${qs({ status })}`),
  hcCreateChecklist: (s, c, input, key) => send(s, "POST", `${h(c)}/checklists`, input, undefined, key),
  hcChecklist: (s, c, id, date) => get(s, `${h(c)}/checklists/${e(id)}${qs({ date })}`),
  hcUpdateChecklist: (s, c, id, input, v) => send(s, "PATCH", `${h(c)}/checklists/${e(id)}`, input, v),
  hcArchiveChecklist: (s, c, id, archive, key) => send(s, "POST", `${h(c)}/checklists/${e(id)}/${archive ? "archive" : "restore"}`, {}, undefined, key),
  hcTickChecklist: (s, c, id, date, item, input, key) => send(s, "PUT", `${h(c)}/checklists/${e(id)}/runs/${date}/items/${e(item)}`, input, undefined, key),
  hcTemplates: (s, c, status) => get(s, `${h(c)}/checklist-templates${qs({ status })}`),
  hcCreateTemplate: (s, c, input, key) => send(s, "POST", `${h(c)}/checklist-templates`, input, undefined, key),
  hcUpdateTemplate: (s, c, id, input, v) => send(s, "PATCH", `${h(c)}/checklist-templates/${e(id)}`, input, v),
  hcArchiveTemplate: (s, c, id, archive, key) => send(s, "POST", `${h(c)}/checklist-templates/${e(id)}/${archive ? "archive" : "restore"}`, {}, undefined, key),

  hcGroceryItems: (s, c, q = {}) => get(s, `${h(c)}/groceries/items${qs({ status: q.status })}`),
  hcCreateGroceryItem: (s, c, input, key) => send(s, "POST", `${h(c)}/groceries/items`, input, undefined, key),
  hcUpdateGroceryItem: (s, c, id, input, v) => send(s, "PATCH", `${h(c)}/groceries/items/${e(id)}`, input, v),
  hcReviewGroceries: (s, c, decisions, key) => send(s, "POST", `${h(c)}/groceries/items/review`, { decisions }, undefined, key),
  hcLists: (s, c, status) => get(s, `${h(c)}/groceries/lists${qs({ status })}`),
  hcCreateList: (s, c, input, key) => send(s, "POST", `${h(c)}/groceries/lists`, input, undefined, key),
  hcList: (s, c, id) => get(s, `${h(c)}/groceries/lists/${e(id)}`),
  hcUpdateList: (s, c, id, patch, v) => send(s, "PATCH", `${h(c)}/groceries/lists/${e(id)}`, patch, v),
  hcPurchase: (s, c, l, i, input, key) => send(s, "PUT", `${h(c)}/groceries/lists/${e(l)}/items/${e(i)}/purchase`, input, undefined, key),
  hcCompleteList: (s, c, id, key) => send(s, "POST", `${h(c)}/groceries/lists/${e(id)}/complete`, {}, undefined, key),
  hcAttachReceipt: (s, c, id, input, key) => send(s, "POST", `${h(c)}/groceries/lists/${e(id)}/receipts`, input, undefined, key),
  hcReconcile: (s, c, id, input, v, key) => send(s, "POST", `${h(c)}/groceries/lists/${e(id)}/reconcile`, input, v, key),
  hcInventory: (s, c) => get(s, `${h(c)}/inventory`),
  hcAdjustInventory: (s, c, id, input, v) => send(s, "PATCH", `${h(c)}/inventory/${e(id)}`, input, v),
  hcRequestFromInventory: (s, c, id, quantity, key) => send(s, "POST", `${h(c)}/inventory/${e(id)}/request`, { quantity }, undefined, key),
  hcExpenses: (s, c, month) => get(s, `${h(c)}/expenses${qs({ month })}`),

  hcMealPlan: (s, c, w) => get(s, `${h(c)}/meal-plans/${w}`),
  hcSaveMealPlan: (s, c, w, entries, v) => send(s, "PUT", `${h(c)}/meal-plans/${w}`, { entries }, v || undefined),
  hcCopyMealPlan: (s, c, w, source, key) => send(s, "POST", `${h(c)}/meal-plans/${w}/copy`, { sourceWeekStart: source }, undefined, key),
  hcMealGroceries: (s, c, w, lines, key) => send(s, "POST", `${h(c)}/meal-plans/${w}/grocery-items`, { lines }, undefined, key),

  hcAttendance: (s, c, q) =>
    get<{ items: never[]; total: number }>(s, `${h(c)}/attendance${qs({ from: q.from, to: q.to, staffId: q.staffId, page: q.page, limit: q.pageSize })}`).then((r) => ({
      items: r.items,
      total: r.total,
      page: q.page ?? 1,
      pageSize: q.pageSize ?? 20,
    })),
  hcCorrectAttendance: (s, c, id, input, v, key) => send(s, "POST", `${h(c)}/attendance/${e(id)}/corrections`, input, v, key),
  hcLeaveRequests: (s, c, status) => get(s, `${h(c)}/leave-requests${qs({ status })}`),
  hcLeaveImpact: (s, c, id) => get(s, `${h(c)}/leave-requests/${e(id)}/impact`),
  hcDecideLeave: (s, c, id, input, v, key) => send(s, "POST", `${h(c)}/leave-requests/${e(id)}/decision`, input, v, key),
  hcRecognition: (s, c, staffId) => get(s, `${h(c)}/recognition${qs({ staffId })}`),
  hcGiveRecognition: (s, c, input, key) => send(s, "POST", `${h(c)}/recognition`, input, undefined, key),

  hcHouseRequests: (s, c, status) => get(s, `${h(c)}/house-requests${qs({ status: status === "all" ? undefined : status })}`),
  hcCreateHouseRequest: (s, c, input, key) => send(s, "POST", `${h(c)}/house-requests`, input, undefined, key),
  hcUpdateHouseRequest: (s, c, id, input, v) => send(s, "PATCH", `${h(c)}/house-requests/${e(id)}`, input, v),
  hcAssistantDecision: (s, c, id, decision, key) => send(s, "POST", `${h(c)}/assistant/suggestions/${e(id)}/decision`, { decision }, undefined, key),

  hcGroceryBudgets: (s, c, month) => get(s, `${h(c)}/groceries/budgets${qs({ month })}`),
  hcSetGroceryBudget: (s, c, label, amountMinor) => send(s, "PUT", `${h(c)}/groceries/budgets/${e(label)}`, { amountMinor }),
  hcSetInventoryLowAt: (s, c, id, lowAt, v) => send(s, "PATCH", `${h(c)}/groceries/inventory/${e(id)}`, { lowAt }, v),
  hcRecurringOrders: (s, c) => get(s, `${h(c)}/groceries/recurring`),
  hcSaveRecurringOrder: (s, c, id, input, v, key) =>
    id ? send(s, "PUT", `${h(c)}/groceries/recurring/${e(id)}`, input, v ?? undefined, key) : send(s, "POST", `${h(c)}/groceries/recurring`, input, undefined, key),
  hcSetRecurringOrderActive: (s, c, id, active, v) => send(s, "PATCH", `${h(c)}/groceries/recurring/${e(id)}`, { active }, v),
  hcRunRecurringOrder: (s, c, id, key) => send(s, "POST", `${h(c)}/groceries/recurring/${e(id)}/run`, {}, undefined, key),
  hcNutrition: (s, c) => get(s, `${h(c)}/nutrition`),
  hcSaveNutrition: (s, c, id, input, v) => send(s, "PUT", `${h(c)}/nutrition/${e(id)}`, input, v),
  hcMealSuggestions: (s, c, w) => get(s, `${h(c)}/meal-plans/${w}/suggestions`),
  hcAcceptMealSuggestion: (s, c, w, input, key) => send(s, "POST", `${h(c)}/meal-plans/${w}/suggestions/accept`, input, undefined, key),
  hcTimesheet: (s, c, q) => get(s, `${h(c)}/timesheets${qs(q)}`),
  hcLeaveBalances: (s, c, year) => get(s, `${h(c)}/leave-balances${qs({ year })}`),
  hcRecordLeave: (s, c, input, key) => send(s, "POST", `${h(c)}/leave-requests`, input, undefined, key),

  staffEmployers: (s, c) => get(s, `${m(c)}/employers`),
  staffWorkspace: (s, c, householdId) => get(s, `${m(c)}/workspace${qs({ householdId })}`),
  staffCheckIn: (s, c, input, key) => send(s, "POST", `${m(c)}/attendance/check-in`, input, undefined, key),
  staffCheckOut: (s, c, input, key) => send(s, "POST", `${m(c)}/attendance/check-out`, input, undefined, key),
  staffTickChecklist: (s, c, id, date, item, input, key) => send(s, "PUT", `${m(c)}/checklists/${e(id)}/runs/${date}/items/${e(item)}`, input, undefined, key),
  staffCalendar: (s, c, q) => get(s, `${m(c)}/calendar${qs(q)}`),
  staffGroceries: (s, c, householdId) => get(s, `${m(c)}/groceries${qs({ householdId })}`),
  staffRequestItem: (s, c, input, key) => send(s, "POST", `${m(c)}/groceries/items`, input, undefined, key),
  staffList: (s, c, id) => get(s, `${m(c)}/groceries/lists/${e(id)}`),
  staffPurchase: (s, c, l, i, input, key) => send(s, "PUT", `${m(c)}/groceries/lists/${e(l)}/items/${e(i)}/purchase`, input, undefined, key),
  staffCompleteList: (s, c, id, key) => send(s, "POST", `${m(c)}/groceries/lists/${e(id)}/complete`, {}, undefined, key),
  staffAttachReceipt: (s, c, id, input, key) => send(s, "POST", `${m(c)}/groceries/lists/${e(id)}/receipts`, input, undefined, key),
  staffLeave: (s, c, householdId) => get(s, `${m(c)}/leave-requests${qs({ householdId })}`),
  staffRequestLeave: (s, c, input, key) => send(s, "POST", `${m(c)}/leave-requests`, input, undefined, key),
  staffCancelLeave: (s, c, id, key) => send(s, "POST", `${m(c)}/leave-requests/${e(id)}/cancel`, {}, undefined, key),
  staffTasks: (s, c, householdId, view) => get(s, `${m(c)}/tasks${qs({ householdId, view })}`),
  staffTask: (s, c, id, o) => get(s, `${m(c)}/tasks/${e(id)}${qs({ occurrence: o })}`),
  staffTransition: (s, c, t, o, input, key) => send(s, "POST", `${m(c)}/tasks/${e(t)}/occurrences/${e(o)}/transitions`, input, undefined, key),
  staffTickTaskItem: (s, c, t, o, item, input, key) => send(s, "PUT", `${m(c)}/tasks/${e(t)}/occurrences/${e(o)}/items/${e(item)}`, input, undefined, key),
  staffMealPlan: (s, c, w, householdId) => get(s, `${m(c)}/meal-plans/${w}${qs({ householdId })}`),
  staffRecognition: (s, c, householdId) => get(s, `${m(c)}/recognition${qs({ householdId })}`),
};
