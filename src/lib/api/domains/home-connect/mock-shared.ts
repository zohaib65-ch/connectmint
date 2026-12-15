// Shared state and rules for the HomeConnect mock: who the caller is (household adult or staff), recurrence
// expansion, leave-aware occurrences and checklist runs, and the person references every response carries.
// Business rules: docs/screens.md § HomeConnect Lite, rules 1–13.
import "server-only";
import type { Session } from "../../contract";
import { forbidden, notFound, problem } from "../../errors";
import { accessIn, defineDomainStore } from "../../mock/core";
import { emit, store } from "../../mock/store";
import { isStandaloneScope, standalone, STANDALONE_PREFIX, type StandaloneWho } from "../../mock/standalone";
import {
  buildHomeConnectStore,
  hcAt,
  hcCurrency,
  hcToday,
  hcTz,
  hcWeekStart,
  occId,
  runKey,
  type StoredChecklist,
  type StoredStaff,
  type StoredTask,
} from "../../mock/seeds/home-connect";
import { addDays } from "@/components/shared/data/calendar-utils";
import { featuresForPlan } from "@/lib/entitlements/plans";
import { localDateInZone, minutesInZone } from "@/lib/format/date";
import type {
  ChecklistRun,
  HomeConnectRole,
  LeaveRule,
  Occurrence,
  OccurrenceAction,
  OccurrenceStatus,
  PersonRef,
  Recurrence,
  ScheduleDay,
  StaffPermission,
  Weekday,
} from "./types";

export const hcDb = defineDomainStore("home-connect", () => buildHomeConnectStore());
export const nowIso = () => new Date().toISOString();
export const nextId = (prefix: string) => `${prefix}_${++hcDb().seq}`;
export { hcAt, hcCurrency, hcToday, hcTz, hcWeekStart, occId, runKey };

/** Idempotency: a replayed key returns the first result. */
export async function once<T>(key: string | undefined, fn: () => T | Promise<T>): Promise<T> {
  const db = hcDb();
  if (key && db.idempotency.has(key)) return db.idempotency.get(key) as T;
  const out = await fn();
  if (key) db.idempotency.set(key, out);
  return out;
}

const PRIVATE = "HomeConnect is private to each household. Only adults in the household can open it.";
const STAFF_ONLY = "This workspace is for household staff.";

function planCheck(campId: string, session: Session) {
  const { person, camp, access } = accessIn(session, campId);
  const features = featuresForPlan(camp.plan) as readonly string[];
  if (!features.includes("home_connect"))
    throw problem(423, "plan_locked", "Plus feature", "HomeConnect is part of the Plus plan. Your records are kept.", { feature: "home_connect" } as never);
  return { person, camp, access, features };
}

// ---- Household side --------------------------------------------------------------------------------------------

export type HouseholdWho = {
  personId: string;
  name: string;
  campId: string;
  householdId: string;
  houseNumber: string;
  role: HomeConnectRole;
  manager: boolean;
  premium: boolean;
  tz: string;
  today: string;
  currency: string;
  /** Set for a standalone household (M3): its family permissions and plan features. */
  standalone?: StandaloneWho;
};

/** Household adults who can be assigned work: the camp household's adults, or a standalone household's family. */
export function householdAdults(householdId: string): string[] {
  const h = store().households.find((x) => x.id === householdId);
  return h ? h.adultIds : (standalone()?.adults(householdId) ?? []);
}

/** Verified adults of the caller's own household only (rules 1–3). Admins without a household role are denied. */
export function householdWho(session: Session, campId: string): HouseholdWho {
  if (isStandaloneScope(campId)) {
    const r = standalone();
    if (!r) throw notFound();
    const w = r.who(session, campId.slice(STANDALONE_PREFIX.length));
    return {
      personId: w.personId,
      name: w.name,
      campId,
      householdId: w.householdId,
      houseNumber: "",
      role: w.manager ? "manager" : "contributor",
      manager: w.manager,
      premium: w.features.includes("hc.ai"),
      tz: w.tz,
      today: w.today,
      currency: w.currency,
      standalone: w,
    };
  }
  const { person, camp, access, features } = planCheck(campId, session);
  const m = person.memberships.find((x) => x.campId === campId)!;
  const household = store().households.find((h) => h.id === m.householdId);
  if (!household || !m.roles.includes("resident") || !access.flags.isVerifiedAdult || !household.adultIds.includes(person.id)) throw forbidden(PRIVATE);
  const db = hcDb();
  let member = db.members.get(`${household.id}~${person.id}`);
  if (!member) {
    member = { householdId: household.id, personId: person.id, role: "manager", version: 1 };
    db.members.set(`${household.id}~${person.id}`, member);
  }
  return {
    personId: person.id,
    name: person.name,
    campId,
    householdId: household.id,
    houseNumber: household.houseNumber,
    role: member.role,
    manager: member.role === "manager",
    premium: features.includes("ai"),
    tz: camp.timeZone,
    today: localDateInZone(new Date(), camp.timeZone),
    currency: camp.currency,
  };
}

export function requireManager(w: HouseholdWho, what: string) {
  if (!w.manager) throw forbidden(`Only household managers can ${what}.`);
}

// ---- Staff side ------------------------------------------------------------------------------------------------

export type StaffWho = { personId: string; name: string; campId: string; tz: string; today: string; employments: StoredStaff[]; ended: StoredStaff[] };

const isActive = (s: StoredStaff, today: string) => s.status === "active" && (!s.employment.endDate || s.employment.endDate > today);

export function staffWho(session: Session, campId: string): StaffWho {
  // Standalone (M3 Batch 4): one household per scope. The account's staff record in it acts as the person, because
  // that household's tasks, checklists and leave refer to its staff by staff id.
  if (isStandaloneScope(campId)) {
    const householdId = campId.slice(STANDALONE_PREFIX.length);
    const a = standalone()?.staffAccount(session, householdId);
    if (!a) throw notFound();
    const s = hcDb().staff.get(a.staffId)!;
    const ended = s.status === "ended" || (s.employment.endDate !== undefined && s.employment.endDate <= a.today);
    return { personId: s.id, name: a.name, campId, tz: a.tz, today: a.today, employments: ended || s.status !== "active" ? [] : [s], ended: ended ? [s] : [] };
  }
  const { person, camp, access } = planCheck(campId, session);
  if (!access.permissions.some((p) => p.key === "staff.workspace")) throw forbidden(STAFF_ONLY);
  const today = localDateInZone(new Date(), camp.timeZone);
  const mine = [...hcDb().staff.values()].filter((s) => s.personId === person.id && store().households.find((h) => h.id === s.householdId)?.campId === campId);
  return {
    personId: person.id,
    name: person.name,
    campId,
    tz: camp.timeZone,
    today,
    employments: mine.filter((s) => isActive(s, today)),
    ended: mine.filter((s) => s.status === "ended" || (s.employment.endDate !== undefined && s.employment.endDate <= today)),
  };
}

/** The caller's active employment with a household; any other household id is 404 (never reveals it exists). */
export function employmentOf(w: StaffWho, householdId: string): StoredStaff {
  const s = w.employments.find((x) => x.householdId === householdId);
  if (s) return s;
  const ended = w.ended.find((x) => x.householdId === householdId);
  if (ended) throw forbidden(`Your work with this household ended on ${fmtDay(ended.employment.endDate ?? w.today)}. You can no longer see its tasks.`);
  throw notFound();
}
export function requireStaffPermission(s: StoredStaff, p: StaffPermission, what: string) {
  if (!s.employment.permissions.includes(p)) throw forbidden(`Your employer hasn't allowed you to ${what}. Ask them to change your role in HomeConnect.`);
}

// ---- People ----------------------------------------------------------------------------------------------------

export function staffRecordFor(householdId: string, personId: string): StoredStaff | undefined {
  return [...hcDb().staff.values()].find((s) => s.householdId === householdId && (s.personId === personId || s.id === personId));
}
export function activeStaff(householdId: string): StoredStaff[] {
  const today = hcToday(householdId);
  return [...hcDb().staff.values()].filter((s) => s.householdId === householdId && isActive(s, today));
}

/** A household adult or a staff member of this household (by person id, or staff id for invitations). */
export function personRef(householdId: string, id: string): PersonRef {
  if (householdAdults(householdId).includes(id)) return { id, name: store().people.find((p) => p.id === id)?.name ?? "Household member", kind: "member" };
  const s = staffRecordFor(householdId, id);
  if (s) return { id: s.personId ?? s.id, name: s.name, kind: "staff" };
  return { id, name: store().people.find((p) => p.id === id)?.name ?? "Former staff", kind: "staff" };
}
export const personName = (id: string) => store().people.find((p) => p.id === id)?.name ?? hcDb().staff.get(id)?.name ?? "Someone";

/** Assignees: active staff and household adults (rule HCL-04 "Assign to"). */
export function assignable(householdId: string, id: string): boolean {
  if (householdAdults(householdId).includes(id)) return true;
  return activeStaff(householdId).some((s) => (s.personId ?? s.id) === id);
}
export function requireAssignable(householdId: string, id: string, field = "assigneeId") {
  if (assignable(householdId, id)) return;
  const s = staffRecordFor(householdId, id);
  if (s) throw problem(409, "staff_inactive", "Staff not active", `${s.name} no longer works for your household.`);
  throw problem(422, "validation_failed", "Check the form", "Choose who does this.", { errors: [{ field, code: "invalid", message: "Choose someone from your household or your staff." }] } as never);
}

// ---- Dates, schedules and leave --------------------------------------------------------------------------------

const WD: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
export const weekdayOf = (date: string): Weekday => WD[new Date(`${date}T12:00:00Z`).getUTCDay()]!;
const dom = (date: string) => Number(date.slice(8, 10));
const lastDom = (date: string) => new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0)).getUTCDate();
const daysBetween = (a: string, b: string) => Math.round((new Date(`${b}T12:00:00Z`).getTime() - new Date(`${a}T12:00:00Z`).getTime()) / 86_400_000);
const monthsBetween = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
export const fmtDay = (date: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
export const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

function matchesRule(r: Recurrence, date: string): boolean {
  if (date < r.startDate || (r.endDate && date > r.endDate)) return false;
  const wd = weekdayOf(date);
  const days = r.weekdays?.length ? r.weekdays : [weekdayOf(r.startDate)];
  switch (r.type) {
    case "one_time":
      return date === r.startDate;
    case "daily":
      return true;
    case "weekly":
    case "weekdays":
      return days.includes(wd);
    case "biweekly":
      return days.includes(wd) && Math.floor(daysBetween(hcWeekStart(r.startDate), hcWeekStart(date)) / 7) % 2 === 0;
    case "monthly":
      return dom(date) === Math.min(dom(r.startDate), lastDom(date));
    case "custom": {
      const n = Math.max(1, r.interval ?? 1);
      if (r.unit === "week") return days.includes(wd) && Math.floor(daysBetween(hcWeekStart(r.startDate), hcWeekStart(date)) / 7) % n === 0;
      if (r.unit === "month") return dom(date) === Math.min(dom(r.startDate), lastDom(date)) && monthsBetween(r.startDate, date) % n === 0;
      return daysBetween(r.startDate, date) % n === 0;
    }
  }
}

/** Dates the series happens on between from and to (inclusive): rule, end date or count, minus skipped dates. */
export function datesInRange(r: Recurrence, from: string, to: string): string[] {
  const out: string[] = [];
  const start = r.count ? r.startDate : from > r.startDate ? from : r.startDate;
  let n = 0;
  for (let d = start, i = 0; d <= to && i < 1200; d = addDays(d, 1), i++) {
    if (!matchesRule(r, d)) continue;
    if (r.skipDates?.includes(d)) continue;
    n++;
    if (r.count && n > r.count) break;
    if (d >= from) out.push(d);
    if (r.type === "one_time") break;
  }
  return out;
}
export const happensOn = (r: Recurrence, date: string) => datesInRange(r, date, date).length > 0;

export function scheduleOn(days: ScheduleDay[], date: string) {
  const d = days.find((x) => x.weekday === weekdayOf(date));
  return d ? { start: d.start, end: d.end } : undefined;
}

/** Approved or pending leave covering a date for a staff member of this household. */
export function leaveOn(householdId: string, personId: string, date: string): { status: "approved" | "pending"; id: string; type: string; partOfDay: string } | undefined {
  const s = staffRecordFor(householdId, personId);
  if (!s) return undefined;
  const hits = [...hcDb().leave.values()].filter((l) => l.staffId === s.id && (l.status === "approved" || l.status === "pending") && l.startDate <= date && l.endDate >= date);
  const hit = hits.find((l) => l.status === "approved") ?? hits[0];
  return hit ? { status: hit.status as "approved" | "pending", id: hit.id, type: hit.type, partOfDay: hit.partOfDay } : undefined;
}

// ---- Occurrences -----------------------------------------------------------------------------------------------

export type Viewer = { kind: "household"; personId: string; role: HomeConnectRole } | { kind: "staff"; personId: string };

const DONE: OccurrenceStatus[] = ["awaiting_verification", "completed", "verified", "skipped", "archived"];

/** Who the leave rule hands an occurrence or run to on a leave day. */
export function applyLeave(householdId: string, assigneeId: string, date: string, rule: LeaveRule | undefined) {
  const leave = leaveOn(householdId, assigneeId, date);
  if (!leave) return { assigneeId };
  if (leave.status === "pending") return { assigneeId, flag: "pending" as const };
  if (rule?.mode === "skip") return { assigneeId, skipped: true, note: `${personRef(householdId, assigneeId).name} is on leave` };
  if (rule?.mode === "reassign" && rule.fallbackPersonId && assignable(householdId, rule.fallbackPersonId))
    return { assigneeId: rule.fallbackPersonId, reassignedFrom: assigneeId, note: `Reassigned from ${personRef(householdId, assigneeId).name}, who is on leave` };
  return { assigneeId, flag: "approved" as const };
}

export function occurrenceOf(t: StoredTask, date: string, viewer: Viewer): Occurrence {
  const db = hcDb();
  const st = db.occStates.get(occId(t.id, date));
  const today = hcToday(t.householdId);
  const tpl = t.checklistTemplateId ? db.templates.get(t.checklistTemplateId) : undefined;
  let assigneeId = st?.assigneeId ?? t.assigneeId;
  let status: OccurrenceStatus = st?.status ?? "assigned";
  const dueTime = st?.dueTime ?? t.recurrence.dueTime;
  const created = t.createdAt;
  const assignedAt = hcAt(t.householdId, date, "06:00") > created ? hcAt(t.householdId, date, "06:00") : created;
  const timeline: Occurrence["timeline"] = [
    { stage: "assigned", actor: personName(t.createdById), at: assignedAt },
    { stage: "notified", at: new Date(new Date(assignedAt).getTime() + 60_000).toISOString() },
  ];
  let leaveNote: string | undefined;
  let assigneeOnLeave: Occurrence["assigneeOnLeave"];
  if (!st?.status && !st?.assigneeId) {
    const applied = applyLeave(t.householdId, assigneeId, date, t.leaveRule);
    if (applied.skipped) {
      status = "skipped";
      leaveNote = applied.note;
      timeline.push({ stage: "skipped", at: assignedAt, note: applied.note });
    } else if (applied.reassignedFrom) {
      assigneeId = applied.assigneeId;
      leaveNote = applied.note;
      timeline.push({ stage: "reassigned", at: assignedAt, note: applied.note });
    } else if (applied.flag) assigneeOnLeave = applied.flag;
  }
  for (const e of st?.timeline ?? []) timeline.push({ ...e, actor: e.actor ? personName(e.actor) : undefined });
  if (t.archivedAt && !DONE.includes(status) && date >= localDateInZone(t.archivedAt, hcTz(t.householdId))) status = "archived";
  const open = status === "assigned" || status === "in_progress";
  if (open && date < today) status = "overdue";
  const underlying = st?.status ?? "assigned";
  const items = tpl ? tpl.items.map((it, i) => ({ id: `i${i}`, label: it.label, required: it.required, done: Boolean(st?.ticks[`i${i}`]?.done), doneAt: st?.ticks[`i${i}`]?.at, doneBy: st?.ticks[`i${i}`] ? personName(st.ticks[`i${i}`]!.by) : undefined })) : undefined;

  const actions: OccurrenceAction[] = [];
  const working = status === "assigned" || status === "in_progress" || status === "overdue";
  const mayWork = viewer.kind === "household" || viewer.personId === assigneeId;
  if (working && mayWork) {
    if (underlying === "assigned") actions.push("start");
    actions.push("complete", "tick");
  }
  if (viewer.kind === "household" && viewer.role === "manager") {
    if (status === "awaiting_verification") actions.push("verify", "send_back");
    if (working) actions.push("skip", "reassign");
  }
  return {
    id: occId(t.id, date),
    taskId: t.id,
    propertyId: t.propertyId,
    title: st?.title ?? t.title,
    dueDate: date,
    dueTime,
    assignee: personRef(t.householdId, assigneeId),
    status,
    requiresVerification: t.requiresVerification,
    checklist: items ? { items } : undefined,
    timeline,
    allowedActions: actions,
    assigneeOnLeave,
    leaveNote,
    version: st?.version ?? 1,
  };
}

/** Occurrences of a household's live series between two dates (archived series stop at the archive date). */
export function occurrencesBetween(householdId: string, from: string, to: string, viewer: Viewer, filter?: (t: StoredTask) => boolean): Occurrence[] {
  const out: Occurrence[] = [];
  for (const t of hcDb().tasks.values()) {
    if (t.householdId !== householdId || (filter && !filter(t))) continue;
    const end = t.archivedAt ? addDays(localDateInZone(t.archivedAt, hcTz(householdId)), -1) : to;
    for (const d of datesInRange(t.recurrence, from, end < to ? end : to)) out.push(occurrenceOf(t, d, viewer));
  }
  return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || (a.dueTime ?? "99").localeCompare(b.dueTime ?? "99"));
}

/** Parse an occurrence id and check it belongs to this task and happens on that date. */
export function occurrenceDate(t: StoredTask, occurrenceId: string): string {
  const [taskId, date] = occurrenceId.split("~");
  if (taskId !== t.id || !date || !happensOn(t.recurrence, date)) throw notFound();
  return date;
}

export function taskOf(householdId: string, taskId: string): StoredTask {
  const t = hcDb().tasks.get(taskId);
  if (!t || t.householdId !== householdId) throw notFound();
  return t;
}

export function nextDue(t: StoredTask): string | undefined {
  if (t.archivedAt) return undefined;
  const today = hcToday(t.householdId);
  return datesInRange(t.recurrence, today, addDays(today, 400))[0];
}

/** Future occurrences that fall outside a staff member's working hours (schedule changes and new tasks). */
export function outsideHours(days: ScheduleDay[], r: Recurrence, from: string, to: string): string[] {
  if (!r.dueTime) return [];
  return datesInRange(r, from, to).filter((d) => {
    const s = scheduleOn(days, d);
    return !s || minutes(r.dueTime!) < minutes(s.start) || minutes(r.dueTime!) > minutes(s.end);
  });
}

// ---- Checklist runs --------------------------------------------------------------------------------------------

export function revisionAt(c: StoredChecklist, date: string) {
  const revs = c.revisions.filter((r) => r.from <= date);
  return revs.at(-1) ?? c.revisions[0]!;
}

export function runOf(c: StoredChecklist, date: string): ChecklistRun {
  const rev = revisionAt(c, date);
  const ticks = hcDb().runTicks.get(runKey(c.id, date)) ?? {};
  const happens = happensOn(rev.recurrence, date) && !(c.archivedAt && date >= localDateInZone(c.archivedAt, hcTz(c.householdId)));
  const applied = happens ? applyLeave(c.householdId, rev.assigneeId, date, rev.leaveRule) : { assigneeId: rev.assigneeId };
  return {
    date,
    assignee: personRef(c.householdId, applied.assigneeId),
    status: !happens ? "none" : "skipped" in applied && applied.skipped ? "skipped" : "scheduled",
    note: "note" in applied ? applied.note : undefined,
    items: rev.items.map((i) => ({ itemId: i.id, label: i.label, required: i.required, done: Boolean(ticks[i.id]?.done), doneAt: ticks[i.id]?.at, doneBy: ticks[i.id] ? personName(ticks[i.id]!.by) : undefined })),
  };
}

export function checklistOf(householdId: string, id: string): StoredChecklist {
  const c = hcDb().checklists.get(id);
  if (!c || c.householdId !== householdId) throw notFound();
  return c;
}

export function setRunTick(c: StoredChecklist, date: string, itemId: string, done: boolean, by: string) {
  const run = runOf(c, date);
  if (run.status !== "scheduled") throw problem(409, "conflict", "No checklist that day", run.status === "skipped" ? "This checklist is skipped that day because of leave." : "This checklist doesn't run on that date.");
  if (!run.items.some((i) => i.itemId === itemId)) throw notFound();
  const db = hcDb();
  const ticks = db.runTicks.get(runKey(c.id, date)) ?? {};
  ticks[itemId] = { done, at: nowIso(), by };
  db.runTicks.set(runKey(c.id, date), ticks);
  const after = runOf(c, date);
  return { progress: { done: after.items.filter((i) => i.done).length, total: after.items.length } };
}

// ---- Realtime --------------------------------------------------------------------------------------------------

/** household:{id}:home-connect events carry ids and status only (never free text). `staffIds` scopes staff delivery. */
export function emitHc(campId: string, householdId: string, type: string, data: Record<string, unknown> & { staffIds?: string[] }) {
  emit(campId, { topic: `household:${householdId}:home-connect`, type, occurredAt: nowIso(), data });
}

/** Server-side topic filter: household adults get every event; staff only events about their own records. */
export function hcTopicAllowed(personId: string, topic: string, data: unknown): boolean {
  const householdId = topic.split(":")[1];
  if (!householdId) return false;
  const h = store().households.find((x) => x.id === householdId);
  if (h?.adultIds.includes(personId)) return true;
  const s = staffRecordFor(householdId, personId);
  if (!s || s.status !== "active") return false;
  const ids = (data as { staffIds?: string[] } | null)?.staffIds ?? [];
  return ids.includes(personId);
}

export const nowMinutesIn = (tz: string) => minutesInZone(new Date(), tz);
