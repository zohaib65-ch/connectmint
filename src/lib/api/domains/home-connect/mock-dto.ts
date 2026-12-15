// Store record → API shape mappers for the HomeConnect mock (the http adapter receives these shapes directly).
import "server-only";
import { store } from "../../mock/store";
import type { StoredChecklist, StoredGrocery, StoredList, StoredStaff, StoredTask, StoredTemplate } from "../../mock/seeds/home-connect";
import { standalone } from "../../mock/standalone";
import { activeStaff, hcDb, hcToday, householdAdults, leaveOn, nextDue, personName, personRef, revisionAt, runOf, scheduleOn, staffRecordFor } from "./mock-shared";
import type {
  AttendanceRecord,
  AttendanceStatus,
  Checklist,
  ChecklistTemplate,
  GroceryItem,
  HcPerson,
  HouseRequest,
  LeaveRequest,
  ListItem,
  Money,
  Recognition,
  ShoppingListDetail,
  ShoppingListSummary,
  StaffProfile,
  TaskSeries,
} from "./types";
import type { StoredAttendance, StoredHouseRequest, StoredLeave, StoredRecognition } from "../../mock/seeds/home-connect";
import { addDays } from "@/components/shared/data/calendar-utils";

export const money = (amountMinor: number, currency: string): Money => ({ amountMinor, currency });
const houseOf = (householdId: string) => store().households.find((h) => h.id === householdId)?.houseNumber ?? "";

export function seriesOf(t: StoredTask): TaskSeries {
  const tpl = t.checklistTemplateId ? hcDb().templates.get(t.checklistTemplateId) : undefined;
  return {
    id: t.id,
    title: t.title,
    details: t.details,
    assignee: personRef(t.householdId, t.assigneeId),
    recurrence: t.recurrence,
    leaveRule: t.leaveRule,
    leaveFallback: t.leaveRule?.fallbackPersonId ? personRef(t.householdId, t.leaveRule.fallbackPersonId) : undefined,
    requiresVerification: t.requiresVerification,
    checklistTemplateId: t.checklistTemplateId,
    checklistTitle: tpl?.title,
    propertyId: t.propertyId,
    nextDue: nextDue(t),
    archivedAt: t.archivedAt,
    createdBy: personRef(t.householdId, t.createdById),
    version: t.version,
  };
}

export function checklistDto(c: StoredChecklist): Checklist {
  const today = hcToday(c.householdId);
  const rev = revisionAt(c, today);
  const run = runOf(c, today);
  return {
    id: c.id,
    title: rev.title,
    items: rev.items,
    assignee: personRef(c.householdId, rev.assigneeId),
    recurrence: rev.recurrence,
    leaveRule: rev.leaveRule,
    today: run.status === "scheduled" ? { done: run.items.filter((i) => i.done).length, total: run.items.length } : undefined,
    archivedAt: c.archivedAt,
    fromTemplateId: c.fromTemplateId,
    createdBy: personRef(c.householdId, c.createdById),
    version: c.version,
  };
}

export function templateDto(t: StoredTemplate, householdId: string): ChecklistTemplate {
  const usedBy = [...hcDb().checklists.values()].filter((c) => c.householdId === householdId && c.fromTemplateId === t.id && !c.archivedAt).length;
  return { id: t.id, title: t.title, itemCount: t.items.length, items: t.items, source: t.householdId ? "household" : "starter", archivedAt: t.archivedAt, usedBy, version: t.householdId ? t.version : undefined };
}

export function groceryDto(g: StoredGrocery): GroceryItem {
  const { householdId, requestedById, reviewedById, ...rest } = g;
  return { ...rest, requestedBy: personRef(householdId, requestedById), reviewedBy: reviewedById ? personName(reviewedById) : undefined };
}

export function listSummary(l: StoredList): ShoppingListSummary {
  const db = hcDb();
  const cur = l.budget?.currency ?? (store().camps.find((c) => c.id === store().households.find((h) => h.id === l.householdId)?.campId)?.currency || "AED");
  const items = l.itemIds.map((id) => db.groceries.get(id)).filter((x): x is StoredGrocery => Boolean(x));
  const est = items.reduce((n, i) => n + (i.estimatedCost?.amountMinor ?? 0), 0);
  const act = Object.values(l.purchases).reduce((n, p) => n + (p.state === "purchased" ? (p.actualCost?.amountMinor ?? 0) : 0), 0);
  return {
    id: l.id,
    title: l.title,
    shopper: personRef(l.householdId, l.shopperId),
    store: l.store,
    dueDate: l.dueDate,
    budget: l.budget,
    estimatedTotal: money(est, cur),
    actualTotal: money(act, cur),
    bought: Object.values(l.purchases).filter((p) => p.state === "purchased").length,
    total: l.itemIds.length,
    status: l.status,
    houseNumber: houseOf(l.householdId),
  };
}

export function listDetail(l: StoredList, viewerId: string, withExpense: boolean): ShoppingListDetail {
  const db = hcDb();
  const items: ListItem[] = l.itemIds
    .map((id) => db.groceries.get(id))
    .filter((x): x is StoredGrocery => Boolean(x))
    .map((g) => {
      const p = l.purchases[g.id];
      return { ...groceryDto(g), purchase: p ? { state: p.state, actualCost: p.actualCost, at: p.at, by: personName(p.by) } : undefined };
    });
  const exp = l.expenseId ? db.expenses.get(l.expenseId) : undefined;
  return {
    list: listSummary(l),
    items,
    receipts: l.receipts.map(({ uploadIds: _u, ...r }) => (void _u, r)),
    expense: withExpense && exp ? { id: exp.id, amount: exp.amount, paidBy: exp.paidBy } : undefined,
    isShopper: l.shopperId === viewerId,
    version: l.version,
  };
}

export function attendanceStatus(a: { checkInAt?: string; checkOutAt?: string }, onLeave: boolean): AttendanceStatus {
  if (a.checkOutAt) return "checked_out";
  if (a.checkInAt) return "checked_in";
  return onLeave ? "on_leave" : "not_checked_in";
}

export function attendanceDto(a: StoredAttendance): AttendanceRecord {
  const s = hcDb().staff.get(a.staffId)!;
  const { staffId: _s, householdId: _h, ...rest } = a;
  void _s;
  void _h;
  const leave = leaveOn(s.householdId, s.personId ?? s.id, a.date);
  return { ...rest, staff: personRef(s.householdId, s.personId ?? s.id), scheduled: scheduleOn(s.schedule, a.date), status: attendanceStatus(a, leave?.status === "approved") };
}

export function leaveDto(l: StoredLeave): LeaveRequest {
  const s = hcDb().staff.get(l.staffId)!;
  const { staffId: _s, householdId, ...rest } = l;
  void _s;
  return { ...rest, staff: personRef(householdId, s.personId ?? s.id), houseNumber: houseOf(householdId) };
}

export function recognitionDto(r: StoredRecognition): Recognition {
  const s = hcDb().staff.get(r.staffId)!;
  const { staffId: _s, householdId, givenById, ...rest } = r;
  void _s;
  return { ...rest, staff: personRef(householdId, s.personId ?? s.id), givenBy: personRef(householdId, givenById), houseNumber: houseOf(householdId) };
}

export function houseRequestDto(h: StoredHouseRequest): HouseRequest {
  const { householdId, assigneeId, reportedById, ...rest } = h;
  return { ...rest, notes: h.notes.map((n) => ({ ...n, by: personName(n.by) })), assignee: assigneeId ? personRef(householdId, assigneeId) : undefined, reportedBy: personRef(householdId, reportedById) };
}

export function peopleOf(householdId: string): HcPerson[] {
  const db = hcDb();
  const own = !store().households.some((x) => x.id === householdId);
  const roleOf = (id: string) => (own ? (standalone()?.liteRole(householdId, id) ?? "contributor") : (db.members.get(`${householdId}~${id}`)?.role ?? "manager"));
  const members: HcPerson[] = householdAdults(householdId).map((id) => ({ ...personRef(householdId, id), homeConnectRole: roleOf(id), status: "active" as const }));
  const staff: HcPerson[] = [...db.staff.values()]
    .filter((s) => s.householdId === householdId)
    .map((s) => ({ ...personRef(householdId, s.personId ?? s.id), jobRole: s.employment.jobRole, jobTitle: s.employment.jobTitle, status: s.status }));
  return [...members, ...staff];
}

export function staffProfile(s: StoredStaff, manager: boolean): StaffProfile {
  const db = hcDb();
  const today = hcToday(s.householdId);
  const pid = s.personId ?? s.id;
  const next14Days = Array.from({ length: 14 }, (_, i) => addDays(today, i)).map((date) => {
    const hours = scheduleOn(s.schedule, date);
    const l = [...db.leave.values()].find((x) => x.staffId === s.id && (x.status === "approved" || x.status === "pending") && x.startDate <= date && x.endDate >= date);
    return { date, hours, leave: l ? { type: l.type, partOfDay: l.partOfDay, status: l.status as "approved" | "pending" } : undefined };
  });
  const tasks = [...db.tasks.values()].filter((t) => t.householdId === s.householdId && t.assigneeId === pid && !t.archivedAt).map((t) => ({ id: t.id, title: t.title, recurrence: t.recurrence }));
  const recognition = [...db.recognition.values()].filter((r) => r.staffId === s.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(recognitionDto);
  const employment = manager ? s.employment : { ...s.employment, pay: undefined };
  return { kind: "staff", person: personRef(s.householdId, pid), status: s.status, login: s.login, employment, schedule: { days: s.schedule }, next14Days, tasks, recognition, version: s.version };
}

export { activeStaff, staffRecordFor };
