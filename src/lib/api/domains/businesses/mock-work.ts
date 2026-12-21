// BusinessConnect M4 Batch 2 mock: scheduling and attendance (rota, rules, clock-in with QR, timesheets, swaps,
// history), tasks and projects (boards, approvals, recurring checklists) and team communication (location threads,
// groups, channels, DMs, files, voice notes, polls). Same store, membership and permission checks as mock.ts; every
// record stays inside its business, and business conversations never mix with camp or household messaging.

import "server-only";
import { forbidden, notFound, problem, validation } from "../../errors";
import { delay } from "../../mock/core";
import { qrDataUrl } from "../../mock/demo-utils";
import { mockUploadUrl } from "../../mock/uploads";
import { addDaysToLocalDate, formatInZone, localDateInZone, zonedToUtc } from "@/lib/format/date";
import type { BusinessesApi } from "./contract";
import {
  ALL_LOCATIONS_ROLES,
  businessesDb,
  canPostIn,
  checkVersion,
  DATE,
  has,
  inScope,
  locationsOf,
  manages,
  memberName,
  moduleOn,
  need,
  nextDue,
  nextId,
  once,
  pausedIds,
  threadMembers,
  threadsFor,
  toShift,
  toTask,
  toThread,
  visibleTasks,
  weekday,
  weekStartOf,
  who,
  writableLocation,
  type StoredChange,
  type StoredEntry,
  type StoredMessage,
  type StoredProject,
  type StoredRecurring,
  type StoredShift,
  type StoredSwap,
  type StoredTask,
  type StoredThread,
  type Who,
} from "./mock";
import type {
  BusinessMessage,
  BusinessProject,
  BusinessTask,
  RecurringChecklist,
  ScheduleAlert,
  ScheduleConflict,
  ScheduleRules,
  ShiftInput,
  ShiftSwap,
  TimeEntry,
  Timesheet,
} from "./types";

type FieldError = { field: string; code: string; message: string };
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DEFAULT_RULES: ScheduleRules = { maxHoursPerDay: 10, maxHoursPerWeek: 48, overtimeAfterHours: 40, minRestHours: 11, minStaffPerDay: 1, openDays: [1, 2, 3, 4, 5], lateAfterMinutes: 10 };
const STAFF_ROLES = ["manager", "employee", "contractor"];

export const rulesOf = (w: Who): ScheduleRules => businessesDb().rules.get(w.b.id) ?? DEFAULT_RULES;
const dateOf = (w: Who, iso: string) => localDateInZone(new Date(iso), w.b.timeZone);
const timeOf = (w: Who, iso: string) => formatInZone(iso, "time", w.b.timeZone);
const dayLabel = (date: string) => formatInZone(date, "date", "UTC");
const minutes = (a: string, b: string) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 60_000));
const hoursText = (m: number) => `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
const locName = (id: string) => businessesDb().locations.get(id)?.name ?? "another location";
const inRange = (date: string, from: string, to: string) => date >= from && date <= to;

function record(w: Who, kind: StoredChange["kind"], summary: string, locationId?: string) {
  businessesDb().history.unshift({ id: nextId("chg"), businessId: w.b.id, locationId, at: new Date().toISOString(), by: w.m.name, kind, summary });
}

// ---- Rules -----------------------------------------------------------------------------------------------------------

/** Every rule a shift for `memberId` would break. Pending leave only warns; everything else blocks. */
function conflictsFor(w: Who, memberId: string, locationId: string, start: string, end: string, ignore: string[] = []): ScheduleConflict[] {
  const db = businessesDb();
  const r = rulesOf(w);
  const m = db.members.get(memberId);
  const out: ScheduleConflict[] = [];
  if (!m || m.businessId !== w.b.id || m.status === "ended" || m.status === "invited" || m.role === "customer") {
    out.push({ code: "inactive", message: "This person isn't an active member of the team.", blocking: true });
    return out;
  }
  if (!ALL_LOCATIONS_ROLES.includes(m.role) && !m.locationIds.includes(locationId)) out.push({ code: "not_at_location", message: `${m.name} doesn't work at ${locName(locationId)}.`, blocking: true });
  const date = dateOf(w, start);
  const mine = db.shifts.filter((s) => s.businessId === w.b.id && s.memberId === memberId && !ignore.includes(s.id));
  const clash = mine.find((s) => s.start < end && s.end > start);
  if (clash) out.push({ code: "overlap", message: `${m.name} already works ${timeOf(w, clash.start)}–${timeOf(w, clash.end)} at ${locName(clash.locationId)} that day.`, blocking: true });
  for (const l of db.leave.values()) {
    if (l.memberId !== memberId || l.from > date || l.to < date) continue;
    if (l.status === "approved") out.push({ code: "on_leave", message: `${m.name} is on approved leave on ${dayLabel(date)}.`, blocking: true });
    if (l.status === "pending") out.push({ code: "leave_pending", message: `${m.name} has asked for leave on ${dayLabel(date)}. It isn't approved yet.`, blocking: false });
  }
  const length = minutes(start, end);
  const day = mine.filter((s) => dateOf(w, s.start) === date).reduce((n, s) => n + minutes(s.start, s.end), 0) + length;
  if (day > r.maxHoursPerDay * 60) out.push({ code: "max_day", message: `That makes ${hoursText(day)} on ${dayLabel(date)}. The most is ${r.maxHoursPerDay} h a day.`, blocking: true });
  const ws = weekStartOf(date);
  const week = mine.filter((s) => inRange(dateOf(w, s.start), ws, addDaysToLocalDate(ws, 6))).reduce((n, s) => n + minutes(s.start, s.end), 0) + length;
  if (week > r.maxHoursPerWeek * 60) out.push({ code: "max_week", message: `That makes ${hoursText(week)} that week. The most is ${r.maxHoursPerWeek} h a week.`, blocking: true });
  const restMs = r.minRestHours * 3_600_000;
  const tight = mine.find((s) => !(s.start < end && s.end > start) && ((Date.parse(start) - Date.parse(s.end) >= 0 && Date.parse(start) - Date.parse(s.end) < restMs) || (Date.parse(s.start) - Date.parse(end) >= 0 && Date.parse(s.start) - Date.parse(end) < restMs)));
  if (tight) out.push({ code: "rest", message: `${m.name} needs ${r.minRestHours} h between shifts. Their other shift is ${dayLabel(dateOf(w, tight.start))} ${timeOf(w, tight.start)}–${timeOf(w, tight.end)}.`, blocking: true });
  return out;
}

function conflictProblem(conflicts: ScheduleConflict[]) {
  const blocking = conflicts.filter((c) => c.blocking);
  return problem(409, "shift_conflict", "This breaks a scheduling rule", blocking.map((c) => c.message).join(" "), { conflicts } as never);
}

function shiftTimes(w: Who, input: ShiftInput) {
  const errors: FieldError[] = [];
  if (!DATE.test(input.date)) errors.push({ field: "date", code: "invalid", message: "Choose a date." });
  if (!TIME.test(input.startTime)) errors.push({ field: "startTime", code: "invalid", message: "Choose a start time." });
  if (!TIME.test(input.endTime)) errors.push({ field: "endTime", code: "invalid", message: "Choose an end time." });
  else if (TIME.test(input.startTime) && input.endTime <= input.startTime) errors.push({ field: "endTime", code: "invalid", message: "End after the start. Shifts can't run past midnight." });
  if (input.note && input.note.length > 200) errors.push({ field: "note", code: "too_long", message: "Keep the note under 200 characters." });
  if (!input.memberId) errors.push({ field: "memberId", code: "required", message: "Choose who works this shift." });
  if (errors.length) throw validation(errors);
  return { start: zonedToUtc(input.date, input.startTime, w.b.timeZone), end: zonedToUtc(input.date, input.endTime, w.b.timeZone) };
}

// ---- Rota, alerts ----------------------------------------------------------------------------------------------------

/** The rota is shared with colleagues (team.view); contractors only see their own shifts. */
const seesRota = (w: Who) => manages(w) || w.perms.includes("team.view");

function rotaStaff(w: Who, locs: string[]) {
  return [...businessesDb().members.values()]
    .filter((m) => m.businessId === w.b.id && (m.status === "active" || m.status === "on_leave") && STAFF_ROLES.includes(m.role) && m.locationIds.some((l) => locs.includes(l)))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Overtime (scheduled hours in a week), coverage (too few people on an open day) and late clock-ins today. */
export function scheduleAlerts(w: Who, from: string, to: string, locs: string[]): ScheduleAlert[] {
  const db = businessesDb();
  const r = rulesOf(w);
  const out: ScheduleAlert[] = [];
  const paused = pausedIds(w.b);
  const shifts = db.shifts.filter((s) => s.businessId === w.b.id && locs.includes(s.locationId));
  const today = w.today;
  const weeks = new Set<string>();
  for (let d = from; d <= to; d = addDaysToLocalDate(d, 1)) weeks.add(weekStartOf(d));
  for (const ws of weeks) {
    const we = addDaysToLocalDate(ws, 6);
    for (const m of rotaStaff(w, locs)) {
      const mins = db.shifts.filter((s) => s.businessId === w.b.id && s.memberId === m.id && inRange(dateOf(w, s.start), ws, we)).reduce((n, s) => n + minutes(s.start, s.end), 0);
      const over = mins - r.overtimeAfterHours * 60;
      if (over > 0)
        out.push({ id: `ot_${m.id}_${ws}`, kind: "overtime", tone: mins > r.maxHoursPerWeek * 60 ? "danger" : "attention", title: `${m.name}: ${hoursText(mins)} the week of ${dayLabel(ws)}`, detail: `${hoursText(over)} over the ${r.overtimeAfterHours} h overtime limit. Move a shift or approve the overtime.`, memberId: m.id, date: ws < from ? from : ws });
    }
  }
  for (let d = from < today ? today : from; d <= to; d = addDaysToLocalDate(d, 1)) {
    if (!r.openDays.includes(weekday(d))) continue;
    for (const l of locs) {
      if (paused.includes(l)) continue;
      const people = new Set(shifts.filter((s) => s.locationId === l && dateOf(w, s.start) === d).map((s) => s.memberId)).size;
      if (people < r.minStaffPerDay)
        out.push({ id: `cov_${l}_${d}`, kind: "coverage", tone: people === 0 ? "danger" : "attention", title: `${locName(l)}: ${people} on shift ${dayLabel(d)}`, detail: `At least ${r.minStaffPerDay} needed. Add a shift or move someone across.`, locationId: l, date: d });
    }
  }
  if (inRange(today, from, to)) {
    const now = Date.now();
    for (const s of shifts) {
      if (dateOf(w, s.start) !== today || Date.parse(s.start) + r.lateAfterMinutes * 60_000 > now || Date.parse(s.end) < now) continue;
      if (db.entries.some((e) => e.shiftId === s.id)) continue;
      out.push({ id: `late_${s.id}`, kind: "late", tone: "danger", title: `${memberName(s.memberId)} hasn't clocked in`, detail: `Shift at ${locName(s.locationId)} started at ${timeOf(w, s.start)}.`, memberId: s.memberId, locationId: s.locationId, date: today });
    }
  }
  const order = { late: 0, overtime: 1, coverage: 2 };
  return out.sort((a, b) => order[a.kind] - order[b.kind] || (a.date ?? "").localeCompare(b.date ?? ""));
}

/** Dashboard additions for managers: schedule alerts for the next week and counts waiting for them. */
export function dashboardWork(w: Who, locs: string[]) {
  const db = businessesDb();
  const on = (m: "scheduling" | "timesheets" | "tasks") => w.features.includes(m) && w.b.modules.includes(m);
  const plans = on("scheduling") && w.perms.includes("schedule.manage");
  const swaps = plans ? [...db.swaps.values()].filter((x) => x.businessId === w.b.id && x.status === "pending" && locs.includes(db.shifts.find((s) => s.id === x.shiftId)?.locationId ?? "")).length : 0;
  const lastWeek = weekStartOf(addDaysToLocalDate(w.today, -7));
  const timesheets =
    plans && on("timesheets")
      ? [...db.timesheets.values()].filter((t) => t.businessId === w.b.id && t.status === "submitted" && t.memberId !== w.m.id && db.members.get(t.memberId)?.locationIds.some((l) => locs.includes(l)) && t.weekStart <= lastWeek).length
      : 0;
  const reviews = on("tasks") && w.perms.includes("tasks.manage") ? [...db.tasks.values()].filter((t) => t.businessId === w.b.id && t.status === "review" && locs.includes(t.locationId) && t.assigneeId !== w.m.id).length : 0;
  const alerts = plans ? scheduleAlerts(w, w.today, addDaysToLocalDate(w.today, 6), locs).slice(0, 4) : [];
  return { alerts, swaps, timesheets, reviews };
}

// ---- Attendance --------------------------------------------------------------------------------------------------------

function toEntry(w: Who, e: StoredEntry): TimeEntry {
  const s = e.shiftId ? businessesDb().shifts.find((x) => x.id === e.shiftId) : undefined;
  const late = Boolean(s && Date.parse(e.clockIn) > Date.parse(s.start) + rulesOf(w).lateAfterMinutes * 60_000);
  return { id: e.id, memberId: e.memberId, memberName: memberName(e.memberId), locationId: e.locationId, shiftId: e.shiftId, clockIn: e.clockIn, clockOut: e.clockOut, method: e.method, breakMinutes: e.breakMinutes, late };
}
const workedOf = (e: StoredEntry) => (e.clockOut ? Math.max(0, minutes(e.clockIn, e.clockOut) - e.breakMinutes) : 0);

export function timesheetOf(w: Who, memberId: string, weekStart: string): Timesheet {
  const db = businessesDb();
  const weekEnd = addDaysToLocalDate(weekStart, 6);
  const stored = db.timesheets.get(`${memberId}~${weekStart}`);
  const entries = db.entries.filter((e) => e.businessId === w.b.id && e.memberId === memberId && inRange(dateOf(w, e.clockIn), weekStart, weekEnd)).sort((a, b) => a.clockIn.localeCompare(b.clockIn));
  const scheduled = db.shifts.filter((s) => s.businessId === w.b.id && s.memberId === memberId && inRange(dateOf(w, s.start), weekStart, weekEnd)).reduce((n, s) => n + minutes(s.start, s.end), 0);
  const worked = entries.reduce((n, e) => n + workedOf(e), 0);
  return {
    id: `ts~${memberId}~${weekStart}`,
    memberId,
    memberName: memberName(memberId),
    weekStart,
    weekEnd,
    entries: entries.map((e) => toEntry(w, e)),
    scheduledMinutes: scheduled,
    workedMinutes: worked,
    overtimeMinutes: Math.max(0, worked - rulesOf(w).overtimeAfterHours * 60),
    status: stored?.status ?? "open",
    decision: stored?.decision,
    version: stored?.version ?? 0,
  };
}
function parseTimesheetId(w: Who, id: string) {
  const [, memberId, weekStart] = id.split("~");
  const m = memberId ? businessesDb().members.get(memberId) : undefined;
  if (!m || m.businessId !== w.b.id || !weekStart || !DATE.test(weekStart)) throw notFound();
  return { m, weekStart };
}

// ---- Swaps -------------------------------------------------------------------------------------------------------------

function toSwap(w: Who, x: StoredSwap): ShiftSwap {
  const s = businessesDb().shifts.find((y) => y.id === x.shiftId);
  const shift = s ? toShift(s) : { id: x.shiftId, memberId: x.fromId, memberName: memberName(x.fromId), locationId: "", start: x.requestedAt, end: x.requestedAt, role: "", version: 0 };
  return {
    id: x.id,
    shift,
    from: { id: x.fromId, name: memberName(x.fromId) },
    to: x.toId ? { id: x.toId, name: memberName(x.toId) } : undefined,
    reason: x.reason,
    status: x.status,
    requestedAt: x.requestedAt,
    decision: x.decision,
    conflicts: x.status === "pending" && x.toId && s ? conflictsFor(w, x.toId, s.locationId, s.start, s.end, [s.id]) : [],
    version: x.version,
  };
}

// ---- Tasks ---------------------------------------------------------------------------------------------------------

/** Makes the task for every due date of each active recurring checklist up to today (at most a week back). */
function materialize(w: Who) {
  const db = businessesDb();
  for (const r of db.recurring.values()) {
    if (r.businessId !== w.b.id || !r.active) continue;
    let guard = 0;
    while (r.nextDueOn <= w.today && guard++ < 7) {
      const id = `tk_${r.id}_${r.nextDueOn}`;
      if (!db.tasks.has(id))
        db.tasks.set(id, {
          id,
          businessId: r.businessId,
          title: r.title,
          locationId: r.locationId,
          assigneeId: r.assigneeId,
          dueOn: r.nextDueOn,
          priority: "normal",
          status: "open",
          recurringId: r.id,
          checklist: r.items.map((label, i) => ({ id: `ci_${id}_${i}`, label, done: false })),
          requiresApproval: r.requiresApproval,
          version: 1,
        });
      r.nextDueOn = nextDue(r.repeat, addDaysToLocalDate(r.nextDueOn, 1));
    }
  }
}

function taskIn(w: Who, taskId: string) {
  const t = businessesDb().tasks.get(taskId);
  if (!t || t.businessId !== w.b.id || !w.scope.includes(t.locationId)) throw notFound();
  if (!w.perms.includes("tasks.manage") && t.assigneeId !== w.m.id) throw notFound();
  return t;
}
function assignable(w: Who, memberId: string | undefined, locationId: string, field = "assigneeId"): FieldError | null {
  if (!memberId) return null;
  const a = businessesDb().members.get(memberId);
  if (!a || a.businessId !== w.b.id || a.status === "ended" || a.role === "customer" || (!ALL_LOCATIONS_ROLES.includes(a.role) && !a.locationIds.includes(locationId))) return { field, code: "invalid", message: "Choose someone who works at this location." };
  return null;
}

function toProject(w: Who, p: StoredProject): BusinessProject {
  const db = businessesDb();
  const list = [...db.tasks.values()].filter((t) => t.projectId === p.id);
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    locationId: p.locationId,
    clientId: p.clientId,
    clientName: p.clientId ? db.clients.get(p.clientId)?.name : undefined,
    lead: p.leadId ? { id: p.leadId, name: memberName(p.leadId) } : undefined,
    dueOn: p.dueOn,
    status: p.status,
    counts: { total: list.length, done: list.filter((t) => t.status === "done").length, review: list.filter((t) => t.status === "review").length, overdue: list.filter((t) => t.status !== "done" && t.dueOn && t.dueOn < w.today).length },
    version: p.version,
  };
}

function toRecurring(r: StoredRecurring): RecurringChecklist {
  const last = [...businessesDb().tasks.values()].filter((t) => t.recurringId === r.id).sort((a, b) => (b.dueOn ?? "").localeCompare(a.dueOn ?? ""))[0];
  return {
    id: r.id,
    title: r.title,
    locationId: r.locationId,
    assignee: r.assigneeId ? { id: r.assigneeId, name: memberName(r.assigneeId) } : undefined,
    items: [...r.items],
    repeat: { ...r.repeat },
    requiresApproval: r.requiresApproval,
    active: r.active,
    nextDueOn: r.nextDueOn,
    lastRun: last ? { taskId: last.id, dueOn: last.dueOn ?? "", status: last.status } : undefined,
    version: r.version,
  };
}

// ---- Messages ----------------------------------------------------------------------------------------------------------

function threadIn(w: Who, threadId: string) {
  const t = threadsFor(w).find((x) => x.id === threadId);
  if (!t) throw notFound();
  return t;
}
function messageIn(w: Who, messageId: string) {
  const db = businessesDb();
  const x = db.messages.find((m) => m.id === messageId);
  if (!x) throw notFound();
  const t = threadIn(w, x.threadId);
  return { x, t };
}
function toMessage(w: Who, x: StoredMessage): BusinessMessage {
  const db = businessesDb();
  const reply = x.replyToId ? db.messages.find((m) => m.id === x.replyToId) : undefined;
  const p = x.pollId ? db.polls.get(x.pollId) : undefined;
  return {
    id: x.id,
    threadId: x.threadId,
    from: { id: x.fromId, name: memberName(x.fromId) },
    body: x.deleted ? "" : x.body,
    at: x.at,
    editedAt: x.editedAt,
    deleted: x.deleted,
    mine: x.fromId === w.m.id,
    attachments: x.deleted ? [] : x.attachments.map((a) => ({ ...a })),
    reactions: x.deleted ? [] : [...x.reactions.entries()].filter(([, who]) => who.size).map(([emoji, who]) => ({ emoji, count: who.size, mine: who.has(w.m.id) })),
    replyTo: reply ? { id: reply.id, authorName: memberName(reply.fromId), excerpt: reply.deleted ? "Message deleted" : (reply.body || (reply.attachments[0]?.kind === "audio" ? "Voice note" : (reply.attachments[0]?.name ?? ""))).slice(0, 120) } : undefined,
    poll:
      p && !x.deleted
        ? {
            id: p.id,
            question: p.question,
            options: p.options.map((o) => ({ id: o.id, label: o.label, votes: [...p.votes.values()].filter((v) => v.includes(o.id)).length })),
            multiple: p.multiple,
            closed: p.closed,
            myVotes: p.votes.get(w.m.id) ?? [],
            totalVoters: [...p.votes.values()].filter((v) => v.length).length,
          }
        : undefined,
  };
}
function mustPost(w: Who, t: StoredThread) {
  if (!canPostIn(w, t)) throw forbidden("Only managers post in this channel. You can read it and react.");
}

// ---- API ---------------------------------------------------------------------------------------------------------------

type WorkKeys =
  | "businessSchedule"
  | "createBusinessShift"
  | "updateBusinessShift"
  | "deleteBusinessShift"
  | "checkBusinessShift"
  | "businessScheduleHistory"
  | "businessClockState"
  | "businessClockIn"
  | "businessClockOut"
  | "businessCheckInPoster"
  | "businessTimesheets"
  | "submitBusinessTimesheet"
  | "decideBusinessTimesheet"
  | "businessSwaps"
  | "requestBusinessSwap"
  | "decideBusinessSwap"
  | "cancelBusinessSwap"
  | "businessTasks"
  | "createBusinessTask"
  | "setBusinessTaskStatus"
  | "reviewBusinessTask"
  | "setBusinessChecklistItem"
  | "businessProjects"
  | "createBusinessProject"
  | "setBusinessProjectStatus"
  | "businessRecurringChecklists"
  | "createBusinessRecurring"
  | "setBusinessRecurringActive"
  | "businessThreads"
  | "businessThread"
  | "createBusinessThread"
  | "sendBusinessMessage"
  | "editBusinessMessage"
  | "deleteBusinessMessage"
  | "reactBusinessMessage"
  | "createBusinessPoll"
  | "voteBusinessPoll";

export const businessWorkMock: Pick<BusinessesApi, WorkKeys> = {
  // ---- Schedule ----
  async businessSchedule(session, businessId, range, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "schedule.view");
    moduleOn(w, "scheduling");
    if (!DATE.test(range.from) || !DATE.test(range.to) || range.to < range.from || range.to > addDaysToLocalDate(range.from, 41)) throw validation([{ field: "from", code: "invalid", message: "Choose up to six weeks." }]);
    const db = businessesDb();
    const locs = inScope(w, locationId);
    const all = seesRota(w);
    const r = rulesOf(w);
    const staff = all ? rotaStaff(w, locs) : [w.m];
    const ids = new Set(staff.map((m) => m.id));
    const shifts = db.shifts.filter((s) => s.businessId === w.b.id && locs.includes(s.locationId) && inRange(dateOf(w, s.start), range.from, range.to) && (all || s.memberId === w.m.id));
    for (const s of shifts) ids.add(s.memberId);
    const ws = weekStartOf(range.from);
    const weekMins = (id: string) => db.shifts.filter((s) => s.businessId === w.b.id && s.memberId === id && inRange(dateOf(w, s.start), ws, addDaysToLocalDate(ws, 6))).reduce((n, s) => n + minutes(s.start, s.end), 0);
    const people = [...ids].map((id) => db.members.get(id)!).filter(Boolean);
    return {
      from: range.from,
      to: range.to,
      shifts: shifts.sort((a, b) => a.start.localeCompare(b.start)).map(toShift),
      leave: [...db.leave.values()]
        .filter((l) => l.businessId === w.b.id && ids.has(l.memberId) && l.from <= range.to && l.to >= range.from && (l.status === "approved" || (l.status === "pending" && (manages(w) || l.memberId === w.m.id))))
        .map((l) => ({ id: l.id, memberId: l.memberId, memberName: memberName(l.memberId), kind: l.kind, from: l.from, to: l.to, status: l.status as "approved" | "pending" })),
      staff: people
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((m) => {
          const mins = weekMins(m.id);
          return { id: m.id, name: m.name, jobTitle: m.jobTitle, locationIds: [...m.locationIds], scheduledMinutes: mins, overtimeMinutes: Math.max(0, mins - r.overtimeAfterHours * 60) };
        }),
      rules: { ...r, openDays: [...r.openDays] },
      alerts: manages(w) ? scheduleAlerts(w, range.from, range.to, locs) : [],
      pendingSwaps: [...db.swaps.values()].filter((x) => x.businessId === w.b.id && x.status === "pending" && (w.perms.includes("schedule.manage") ? locs.includes(db.shifts.find((s) => s.id === x.shiftId)?.locationId ?? "") : x.fromId === w.m.id || x.toId === w.m.id)).length,
    };
  },

  async createBusinessShift(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "schedule.manage");
    moduleOn(w, "scheduling");
    const { start, end } = shiftTimes(w, input);
    writableLocation(w, input.locationId);
    return once(`shift:${key}`, () => {
      const conflicts = conflictsFor(w, input.memberId, input.locationId, start, end);
      if (conflicts.some((c) => c.blocking)) {
        record(w, "blocked", `Blocked: a shift for ${memberName(input.memberId)} at ${locName(input.locationId)} on ${dayLabel(input.date)}. ${conflicts.find((c) => c.blocking)!.message}`, input.locationId);
        throw conflictProblem(conflicts);
      }
      const s: StoredShift = { id: nextId("sh"), businessId: w.b.id, memberId: input.memberId, locationId: input.locationId, start, end, note: input.note?.trim() || undefined, version: 1 };
      businessesDb().shifts.push(s);
      record(w, "shift_added", `Added ${memberName(s.memberId)}, ${dayLabel(input.date)} ${input.startTime}–${input.endTime} at ${locName(s.locationId)}.`, s.locationId);
      return toShift(s);
    });
  },

  async updateBusinessShift(session, businessId, shiftId, input, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "schedule.manage");
    moduleOn(w, "scheduling");
    const s = businessesDb().shifts.find((x) => x.id === shiftId && x.businessId === w.b.id);
    if (!s || !w.scope.includes(s.locationId)) throw notFound();
    const { start, end } = shiftTimes(w, input);
    writableLocation(w, input.locationId);
    checkVersion(s.version, version);
    const conflicts = conflictsFor(w, input.memberId, input.locationId, start, end, [s.id]);
    if (conflicts.some((c) => c.blocking)) {
      record(w, "blocked", `Blocked: changing ${memberName(s.memberId)}'s shift on ${dayLabel(input.date)}. ${conflicts.find((c) => c.blocking)!.message}`, input.locationId);
      throw conflictProblem(conflicts);
    }
    const before = `${memberName(s.memberId)} ${dayLabel(dateOf(w, s.start))} ${timeOf(w, s.start)}–${timeOf(w, s.end)}`;
    Object.assign(s, { memberId: input.memberId, locationId: input.locationId, start, end, note: input.note?.trim() || undefined, version: s.version + 1 });
    record(w, "shift_changed", `${before} is now ${memberName(s.memberId)} ${dayLabel(input.date)} ${input.startTime}–${input.endTime} at ${locName(s.locationId)}.`, s.locationId);
    return toShift(s);
  },

  async deleteBusinessShift(session, businessId, shiftId, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "schedule.manage");
    moduleOn(w, "scheduling");
    const db = businessesDb();
    const i = db.shifts.findIndex((x) => x.id === shiftId && x.businessId === w.b.id);
    const s = db.shifts[i];
    if (!s || !w.scope.includes(s.locationId)) throw notFound();
    writableLocation(w, s.locationId);
    checkVersion(s.version, version);
    if (db.entries.some((e) => e.shiftId === s.id)) throw problem(409, "shift_worked", "Already clocked in", "Someone clocked in to this shift, so it stays on the record. Change the times instead.");
    db.shifts.splice(i, 1);
    for (const x of db.swaps.values()) if (x.shiftId === s.id && x.status === "pending") x.status = "cancelled";
    record(w, "shift_removed", `Removed ${memberName(s.memberId)}'s shift, ${dayLabel(dateOf(w, s.start))} ${timeOf(w, s.start)}–${timeOf(w, s.end)} at ${locName(s.locationId)}.`, s.locationId);
  },

  async checkBusinessShift(session, businessId, input, shiftId) {
    const w = who(session, businessId);
    need(w, "schedule.manage");
    moduleOn(w, "scheduling");
    if (!DATE.test(input.date) || !TIME.test(input.startTime) || !TIME.test(input.endTime) || input.endTime <= input.startTime || !input.memberId) return [];
    const start = zonedToUtc(input.date, input.startTime, w.b.timeZone);
    const end = zonedToUtc(input.date, input.endTime, w.b.timeZone);
    return conflictsFor(w, input.memberId, input.locationId, start, end, shiftId ? [shiftId] : []);
  },

  async businessScheduleHistory(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "schedule.manage");
    moduleOn(w, "scheduling");
    const locs = inScope(w, locationId);
    return businessesDb()
      .history.filter((h) => h.businessId === w.b.id && (!h.locationId || locs.includes(h.locationId)))
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 100)
      .map(({ id, at, by, kind, summary }) => ({ id, at, by, kind, summary }));
  },

  // ---- Clock ----
  async businessClockState(session, businessId) {
    await delay();
    const w = who(session, businessId);
    need(w, "schedule.view");
    moduleOn(w, "scheduling");
    const db = businessesDb();
    const now = new Date().toISOString();
    const open = db.entries.find((e) => e.businessId === w.b.id && e.memberId === w.m.id && !e.clockOut);
    const mine = db.shifts.filter((s) => s.businessId === w.b.id && s.memberId === w.m.id && s.end > now).sort((a, b) => a.start.localeCompare(b.start));
    const paused = pausedIds(w.b);
    return {
      open: open ? toEntry(w, open) : null,
      shift: mine[0] ? toShift(mine[0]) : null,
      locations: locationsOf(w.b.id)
        .filter((l) => w.scope.includes(l.id) && !paused.includes(l.id))
        .map((l) => ({ id: l.id, name: l.name, qrRequired: Boolean(l.qrRequired) })),
      today: db.entries
        .filter((e) => e.businessId === w.b.id && e.memberId === w.m.id && dateOf(w, e.clockIn) === w.today)
        .sort((a, b) => a.clockIn.localeCompare(b.clockIn))
        .map((e) => toEntry(w, e)),
    };
  },

  async businessClockIn(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "schedule.view");
    moduleOn(w, "scheduling");
    if (!["app", "qr"].includes(input.method)) throw validation([{ field: "method", code: "invalid", message: "Choose how you're clocking in." }]);
    writableLocation(w, input.locationId);
    const db = businessesDb();
    return once(`clock:${key}`, () => {
      if (db.entries.some((e) => e.businessId === w.b.id && e.memberId === w.m.id && !e.clockOut)) throw problem(409, "already_clocked_in", "Already clocked in", "You're already clocked in. Clock out first.");
      if (input.method === "app" && db.locations.get(input.locationId)?.qrRequired)
        throw validation([{ field: "code", code: "qr_required", message: `${locName(input.locationId)} needs the site QR code to clock in. Scan the poster by the door, or type the code under it.` }]);
      if (input.method === "qr") {
        const code = (input.code ?? "").trim().toUpperCase();
        if (!code) throw validation([{ field: "code", code: "required", message: "Scan the QR poster at the site, or type the code under it." }]);
        const owner = [...db.checkInCodes.entries()].find(([, c]) => c === code)?.[0];
        if (owner !== input.locationId) throw validation([{ field: "code", code: "invalid", message: owner && locationsOf(w.b.id).some((l) => l.id === owner) ? `That's the code for ${locName(owner)}. Choose that location or scan the poster where you are.` : "That code isn't for this location. Scan the poster at the site." }]);
      }
      const now = Date.now();
      const shift = db.shifts.find((s) => s.businessId === w.b.id && s.memberId === w.m.id && s.locationId === input.locationId && Date.parse(s.start) - 60 * 60_000 <= now && Date.parse(s.end) > now);
      const e: StoredEntry = { id: nextId("te"), businessId: w.b.id, memberId: w.m.id, locationId: input.locationId, shiftId: shift?.id, clockIn: new Date(now).toISOString(), method: input.method, breakMinutes: 0 };
      db.entries.push(e);
      return toEntry(w, e);
    });
  },

  async businessClockOut(session, businessId, entryId) {
    await delay();
    const w = who(session, businessId);
    need(w, "schedule.view");
    moduleOn(w, "scheduling");
    const e = businessesDb().entries.find((x) => x.id === entryId && x.businessId === w.b.id && x.memberId === w.m.id);
    if (!e) throw notFound();
    if (e.clockOut) throw problem(409, "already_clocked_out", "Already clocked out", "This clock-in is already closed.");
    e.clockOut = new Date().toISOString();
    e.breakMinutes = minutes(e.clockIn, e.clockOut) > 6 * 60 ? 30 : 0;
    return toEntry(w, e);
  },

  async businessCheckInPoster(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "schedule.manage");
    moduleOn(w, "scheduling");
    inScope(w, locationId);
    const db = businessesDb();
    let code = db.checkInCodes.get(locationId);
    if (!code) {
      code = `${w.b.slug.slice(0, 2).toUpperCase()}-${locationId.slice(-2).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      db.checkInCodes.set(locationId, code);
    }
    return { locationId, locationName: locName(locationId), code, qrUrl: qrDataUrl(code), checkInUrl: `/business/${w.b.slug}/schedule/clock?location=${encodeURIComponent(locationId)}` };
  },

  // ---- Timesheets ----
  async businessTimesheets(session, businessId, weekStart, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "schedule.view");
    moduleOn(w, "timesheets");
    if (!DATE.test(weekStart)) throw validation([{ field: "week", code: "invalid", message: "Choose a week." }]);
    const ws = weekStartOf(weekStart);
    const locs = inScope(w, locationId);
    const db = businessesDb();
    const we = addDaysToLocalDate(ws, 6);
    const people = w.perms.includes("schedule.manage") ? rotaStaff(w, locs) : [w.m];
    return people
      .filter((m) => db.shifts.some((s) => s.memberId === m.id && inRange(dateOf(w, s.start), ws, we)) || db.entries.some((e) => e.memberId === m.id && inRange(dateOf(w, e.clockIn), ws, we)))
      .map((m) => timesheetOf(w, m.id, ws));
  },

  async submitBusinessTimesheet(session, businessId, timesheetId, version) {
    await delay();
    const w = who(session, businessId);
    moduleOn(w, "timesheets");
    const { m, weekStart } = parseTimesheetId(w, timesheetId);
    if (m.id !== w.m.id) throw forbidden("You can only submit your own timesheet.");
    const db = businessesDb();
    const key = `${m.id}~${weekStart}`;
    const cur = db.timesheets.get(key);
    checkVersion(cur?.version ?? 0, version);
    if (cur && (cur.status === "submitted" || cur.status === "approved")) throw problem(409, "already_submitted", "Already sent", "This timesheet is already with your manager.");
    if (weekStart > w.today) throw problem(409, "week_not_started", "Week hasn't started", "You can send a timesheet once the week has started.");
    const week = timesheetOf(w, m.id, weekStart);
    if (week.entries.some((e) => !e.clockOut)) throw problem(409, "open_clock_in", "Still clocked in", "Clock out first, then send your timesheet.");
    if (!week.entries.length) throw problem(409, "no_hours", "No hours yet", "There are no clock-ins this week to send.");
    db.timesheets.set(key, { businessId: w.b.id, memberId: m.id, weekStart, status: "submitted", version: (cur?.version ?? 0) + 1 });
    return timesheetOf(w, m.id, weekStart);
  },

  async decideBusinessTimesheet(session, businessId, timesheetId, decision, note, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "schedule.manage");
    moduleOn(w, "timesheets");
    const { m, weekStart } = parseTimesheetId(w, timesheetId);
    if (!m.locationIds.some((l) => w.scope.includes(l))) throw notFound();
    if (m.id === w.m.id) throw forbidden("Someone else approves your own timesheet.");
    const db = businessesDb();
    const key = `${m.id}~${weekStart}`;
    const cur = db.timesheets.get(key);
    checkVersion(cur?.version ?? 0, version);
    if (!cur || cur.status !== "submitted") throw problem(409, "not_submitted", "Not sent yet", `${m.name} hasn't sent this timesheet yet.`);
    if (decision === "rejected" && !has(note)) throw validation([{ field: "note", code: "required", message: "Say what needs fixing." }]);
    cur.status = decision;
    cur.decision = { by: w.m.name, on: w.today, note: note?.trim() || undefined };
    cur.version++;
    record(w, decision === "approved" ? "timesheet_approved" : "timesheet_returned", decision === "approved" ? `Approved ${m.name}'s timesheet for the week of ${dayLabel(weekStart)}.` : `Sent back ${m.name}'s timesheet for the week of ${dayLabel(weekStart)}: ${note!.trim()}`);
    return timesheetOf(w, m.id, weekStart);
  },

  // ---- Swaps ----
  async businessSwaps(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "schedule.view");
    moduleOn(w, "scheduling");
    const locs = inScope(w, locationId);
    const db = businessesDb();
    const plans = w.perms.includes("schedule.manage");
    return [...db.swaps.values()]
      .filter((x) => {
        if (x.businessId !== w.b.id) return false;
        const s = db.shifts.find((y) => y.id === x.shiftId);
        if (s && !locs.includes(s.locationId)) return false;
        return plans || x.fromId === w.m.id || x.toId === w.m.id;
      })
      .sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending") || b.requestedAt.localeCompare(a.requestedAt))
      .map((x) => toSwap(w, x));
  },

  async requestBusinessSwap(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "schedule.view");
    moduleOn(w, "scheduling");
    const db = businessesDb();
    const s = db.shifts.find((x) => x.id === input.shiftId && x.businessId === w.b.id);
    if (!s || s.memberId !== w.m.id) throw notFound();
    if (Date.parse(s.start) <= Date.now()) throw problem(409, "shift_started", "Shift has started", "You can only swap a shift before it starts.");
    writableLocation(w, s.locationId);
    const errors: FieldError[] = [];
    const to = input.toMemberId ? db.members.get(input.toMemberId) : undefined;
    if (!to || to.id === w.m.id || to.businessId !== w.b.id || to.status !== "active" || !STAFF_ROLES.includes(to.role) || !to.locationIds.includes(s.locationId)) errors.push({ field: "toMemberId", code: "invalid", message: `Choose a colleague who works at ${locName(s.locationId)}.` });
    if (input.reason && input.reason.length > 300) errors.push({ field: "reason", code: "too_long", message: "Keep the reason under 300 characters." });
    if (errors.length) throw validation(errors);
    return once(`swap:${key}`, () => {
      if ([...db.swaps.values()].some((x) => x.shiftId === s.id && x.status === "pending")) throw problem(409, "swap_pending", "Already asked", "There's already a swap request for this shift. Cancel it first.");
      const x: StoredSwap = { id: nextId("sw"), businessId: w.b.id, shiftId: s.id, fromId: w.m.id, toId: to!.id, reason: input.reason?.trim() || undefined, status: "pending", requestedAt: new Date().toISOString(), version: 1 };
      db.swaps.set(x.id, x);
      return toSwap(w, x);
    });
  },

  async decideBusinessSwap(session, businessId, swapId, decision, note, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "schedule.manage");
    moduleOn(w, "scheduling");
    const db = businessesDb();
    const x = db.swaps.get(swapId);
    const s = x ? db.shifts.find((y) => y.id === x.shiftId) : undefined;
    if (!x || x.businessId !== w.b.id || !s || !w.scope.includes(s.locationId)) throw notFound();
    checkVersion(x.version, version);
    if (x.status !== "pending") throw problem(409, "swap_decided", "Already decided", "Someone already decided this swap.");
    if (decision === "approved") {
      writableLocation(w, s.locationId);
      const conflicts = conflictsFor(w, x.toId!, s.locationId, s.start, s.end, [s.id]);
      if (conflicts.some((c) => c.blocking)) {
        record(w, "blocked", `Blocked: swapping ${memberName(x.fromId)}'s ${dayLabel(dateOf(w, s.start))} shift to ${memberName(x.toId)}. ${conflicts.find((c) => c.blocking)!.message}`, s.locationId);
        throw conflictProblem(conflicts);
      }
      s.memberId = x.toId!;
      s.version++;
    }
    x.status = decision;
    x.decision = { by: w.m.name, on: w.today, note: note?.trim() || undefined };
    x.version++;
    record(w, decision === "approved" ? "swap_approved" : "swap_declined", `${decision === "approved" ? "Approved" : "Declined"}: ${memberName(x.toId)} taking ${memberName(x.fromId)}'s ${dayLabel(dateOf(w, s.start))} shift (${locName(s.locationId)}).`, s.locationId);
    return toSwap(w, x);
  },

  async cancelBusinessSwap(session, businessId, swapId, version) {
    await delay();
    const w = who(session, businessId);
    moduleOn(w, "scheduling");
    const x = businessesDb().swaps.get(swapId);
    if (!x || x.businessId !== w.b.id || x.fromId !== w.m.id) throw notFound();
    checkVersion(x.version, version);
    if (x.status !== "pending") throw problem(409, "swap_decided", "Already decided", "This swap was already decided.");
    x.status = "cancelled";
    x.version++;
    return toSwap(w, x);
  },

  // ---- Tasks ----
  async businessTasks(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "tasks.view");
    moduleOn(w, "tasks");
    materialize(w);
    return visibleTasks(w, locationId).map(toTask);
  },

  async createBusinessTask(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "tasks.manage");
    moduleOn(w, "tasks");
    const db = businessesDb();
    const errors: FieldError[] = [];
    if (!has(input.title) || input.title.trim().length > 120) errors.push({ field: "title", code: "required", message: "Describe the task (up to 120 characters)." });
    if (input.description && input.description.length > 1000) errors.push({ field: "description", code: "too_long", message: "Keep the details under 1,000 characters." });
    if (input.dueOn && !DATE.test(input.dueOn)) errors.push({ field: "dueOn", code: "invalid", message: "Choose a date." });
    if (!["low", "normal", "high"].includes(input.priority)) errors.push({ field: "priority", code: "invalid", message: "Choose a priority." });
    const a = assignable(w, input.assigneeId, input.locationId);
    if (a) errors.push(a);
    if (input.projectId) {
      const p = db.projects.get(input.projectId);
      if (!p || p.businessId !== w.b.id || p.locationId !== input.locationId) errors.push({ field: "projectId", code: "invalid", message: "Choose a project at this location." });
      else if (p.status === "done") errors.push({ field: "projectId", code: "invalid", message: "That project is finished. Reopen it first." });
    }
    const items = (input.checklist ?? []).map((x) => x.trim()).filter(Boolean);
    if (items.length > 20 || items.some((x) => x.length > 120)) errors.push({ field: "checklist", code: "invalid", message: "Up to 20 checklist items, each under 120 characters." });
    if (errors.length) throw validation(errors);
    writableLocation(w, input.locationId);
    return once(`task:${key}`, () => {
      const id = nextId("tk");
      const t: StoredTask = {
        id,
        businessId: w.b.id,
        title: input.title.trim(),
        description: input.description?.trim() || undefined,
        locationId: input.locationId,
        assigneeId: input.assigneeId || undefined,
        dueOn: input.dueOn || undefined,
        priority: input.priority,
        status: "open",
        projectId: input.projectId || undefined,
        checklist: items.map((label, i) => ({ id: `ci_${id}_${i}`, label, done: false })),
        requiresApproval: Boolean(input.requiresApproval),
        version: 1,
      };
      db.tasks.set(t.id, t);
      return toTask(t);
    });
  },

  async setBusinessTaskStatus(session, businessId, taskId, status, version) {
    await delay();
    const w = who(session, businessId);
    moduleOn(w, "tasks");
    if (!["open", "in_progress", "review", "done"].includes(status)) throw validation([{ field: "status", code: "invalid", message: "Choose a status." }]);
    const t = taskIn(w, taskId);
    const manager = w.perms.includes("tasks.manage");
    writableLocation(w, t.locationId);
    checkVersion(t.version, version);
    if ((status === "done" || status === "review") && t.checklist.some((c) => !c.done)) throw problem(409, "checklist_open", "Checklist not finished", "Tick every checklist item first.");
    let next: BusinessTask["status"] = status;
    // Work that needs approval goes to review when the assignee finishes it; a manager's "done" on it is the approval.
    if (status === "done" && t.requiresApproval && (!manager || t.assigneeId === w.m.id) && t.status !== "done") next = "review";
    if (status === "review" && !t.requiresApproval) next = "done";
    if (!manager && t.status === "review" && next !== "review") throw forbidden("This is waiting for a manager to approve it.");
    if (next === "done" && t.status === "review") t.review = { by: w.m.name, on: w.today, outcome: "approved" };
    t.status = next;
    t.version++;
    return toTask(t);
  },

  async reviewBusinessTask(session, businessId, taskId, outcome, note, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "tasks.manage");
    moduleOn(w, "tasks");
    const t = taskIn(w, taskId);
    writableLocation(w, t.locationId);
    checkVersion(t.version, version);
    if (t.status !== "review") throw problem(409, "not_in_review", "Not waiting for approval", "This task isn't waiting for approval any more.");
    if (t.assigneeId === w.m.id) throw forbidden("Someone else approves your own work.");
    if (outcome === "returned" && !has(note)) throw validation([{ field: "note", code: "required", message: "Say what needs redoing." }]);
    if (note && note.length > 500) throw validation([{ field: "note", code: "too_long", message: "Keep the note under 500 characters." }]);
    t.status = outcome === "approved" ? "done" : "in_progress";
    t.review = { by: w.m.name, on: w.today, outcome, note: note?.trim() || undefined };
    t.version++;
    return toTask(t);
  },

  async setBusinessChecklistItem(session, businessId, taskId, itemId, done) {
    await delay();
    const w = who(session, businessId);
    moduleOn(w, "tasks");
    const t = taskIn(w, taskId);
    writableLocation(w, t.locationId);
    if (t.status === "done" || t.status === "review") throw problem(409, "task_closed", "Task finished", "Reopen the task to change its checklist.");
    const c = t.checklist.find((x) => x.id === itemId);
    if (!c) throw notFound();
    c.done = done;
    c.doneBy = done ? w.m.name : undefined;
    if (done && t.status === "open") t.status = "in_progress";
    t.version++;
    return toTask(t);
  },

  // ---- Projects ----
  async businessProjects(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "tasks.view");
    moduleOn(w, "tasks");
    const locs = inScope(w, locationId);
    const db = businessesDb();
    const manager = w.perms.includes("tasks.manage");
    return [...db.projects.values()]
      .filter((p) => p.businessId === w.b.id && locs.includes(p.locationId) && (manager || p.leadId === w.m.id || [...db.tasks.values()].some((t) => t.projectId === p.id && t.assigneeId === w.m.id)))
      .sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999"))
      .map((p) => toProject(w, p));
  },

  async createBusinessProject(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "tasks.manage");
    moduleOn(w, "tasks");
    const db = businessesDb();
    const errors: FieldError[] = [];
    if (!has(input.name) || input.name.trim().length > 80) errors.push({ field: "name", code: "required", message: "Name the project (up to 80 characters)." });
    if (input.description && input.description.length > 500) errors.push({ field: "description", code: "too_long", message: "Keep the description under 500 characters." });
    if (input.dueOn && !DATE.test(input.dueOn)) errors.push({ field: "dueOn", code: "invalid", message: "Choose a date." });
    if (input.clientId) {
      const c = db.clients.get(input.clientId);
      if (!c || c.businessId !== w.b.id) errors.push({ field: "clientId", code: "invalid", message: "Choose one of your clients." });
    }
    const lead = assignable(w, input.leadId, input.locationId, "leadId");
    if (lead) errors.push(lead);
    if (errors.length) throw validation(errors);
    writableLocation(w, input.locationId);
    return once(`project:${key}`, () => {
      const p: StoredProject = { id: nextId("pj"), businessId: w.b.id, name: input.name.trim(), description: input.description?.trim() || undefined, locationId: input.locationId, clientId: input.clientId || undefined, leadId: input.leadId || undefined, dueOn: input.dueOn || undefined, status: "active", version: 1 };
      db.projects.set(p.id, p);
      return toProject(w, p);
    });
  },

  async setBusinessProjectStatus(session, businessId, projectId, status, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "tasks.manage");
    moduleOn(w, "tasks");
    const p = businessesDb().projects.get(projectId);
    if (!p || p.businessId !== w.b.id || !w.scope.includes(p.locationId)) throw notFound();
    if (!["active", "on_hold", "done"].includes(status)) throw validation([{ field: "status", code: "invalid", message: "Choose a status." }]);
    writableLocation(w, p.locationId);
    checkVersion(p.version, version);
    if (status === "done" && [...businessesDb().tasks.values()].some((t) => t.projectId === p.id && t.status !== "done")) throw problem(409, "project_open_tasks", "Tasks still open", "Finish or move the open tasks before closing the project.");
    p.status = status;
    p.version++;
    return toProject(w, p);
  },

  // ---- Recurring checklists ----
  async businessRecurringChecklists(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "tasks.manage");
    moduleOn(w, "tasks");
    materialize(w);
    const locs = inScope(w, locationId);
    return [...businessesDb().recurring.values()]
      .filter((r) => r.businessId === w.b.id && locs.includes(r.locationId))
      .sort((a, b) => Number(b.active) - Number(a.active) || a.title.localeCompare(b.title))
      .map(toRecurring);
  },

  async createBusinessRecurring(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "tasks.manage");
    moduleOn(w, "tasks");
    const errors: FieldError[] = [];
    if (!has(input.title) || input.title.trim().length > 80) errors.push({ field: "title", code: "required", message: "Name the checklist (up to 80 characters)." });
    const items = input.items.map((x) => x.trim()).filter(Boolean);
    if (!items.length || items.length > 20 || items.some((x) => x.length > 120)) errors.push({ field: "items", code: "invalid", message: "Add 1 to 20 items, each under 120 characters." });
    const r = input.repeat;
    if (!["day", "week", "month"].includes(r.every)) errors.push({ field: "repeat", code: "invalid", message: "Choose how often it repeats." });
    if (r.every === "week" && (!r.weekdays?.length || r.weekdays.some((d) => d < 0 || d > 6))) errors.push({ field: "weekdays", code: "required", message: "Pick at least one day." });
    if (r.every === "month" && !(r.dayOfMonth && r.dayOfMonth >= 1 && r.dayOfMonth <= 28)) errors.push({ field: "dayOfMonth", code: "invalid", message: "Choose a day from 1 to 28." });
    const a = assignable(w, input.assigneeId, input.locationId);
    if (a) errors.push(a);
    if (errors.length) throw validation(errors);
    writableLocation(w, input.locationId);
    return once(`recurring:${key}`, () => {
      const repeat = { every: r.every, weekdays: r.every === "week" ? [...new Set(r.weekdays)].sort() : undefined, dayOfMonth: r.every === "month" ? r.dayOfMonth : undefined };
      const x: StoredRecurring = { id: nextId("rc"), businessId: w.b.id, title: input.title.trim(), locationId: input.locationId, assigneeId: input.assigneeId || undefined, items, repeat, requiresApproval: input.requiresApproval, active: true, nextDueOn: nextDue(repeat, w.today), version: 1 };
      businessesDb().recurring.set(x.id, x);
      materialize(w);
      return toRecurring(x);
    });
  },

  async setBusinessRecurringActive(session, businessId, checklistId, active, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "tasks.manage");
    moduleOn(w, "tasks");
    const r = businessesDb().recurring.get(checklistId);
    if (!r || r.businessId !== w.b.id || !w.scope.includes(r.locationId)) throw notFound();
    checkVersion(r.version, version);
    if (active && !r.active) r.nextDueOn = nextDue(r.repeat, w.today);
    r.active = active;
    r.version++;
    if (active) materialize(w);
    return toRecurring(r);
  },

  // ---- Messages ----
  async businessThreads(session, businessId) {
    await delay();
    const w = who(session, businessId);
    need(w, "messages.use");
    moduleOn(w, "messaging");
    return threadsFor(w)
      .map((t) => toThread(w, t))
      .sort((a, b) => (b.lastAt ?? "").localeCompare(a.lastAt ?? ""));
  },

  async businessThread(session, businessId, threadId) {
    await delay();
    const w = who(session, businessId);
    need(w, "messages.use");
    moduleOn(w, "messaging");
    const t = threadIn(w, threadId);
    const db = businessesDb();
    const list = db.messages.filter((x) => x.threadId === t.id);
    const read = db.lastRead.get(`${w.m.id}~${t.id}`) ?? "";
    const lastRead = [...list].reverse().find((x) => x.at <= read);
    const detail = {
      thread: toThread(w, t),
      messages: list.map((x) => toMessage(w, x)),
      members: threadMembers(t).map((m) => ({ id: m.id, name: m.name })),
      lastReadId: lastRead && lastRead.id !== list.at(-1)?.id ? lastRead.id : undefined,
    };
    db.lastRead.set(`${w.m.id}~${t.id}`, new Date().toISOString());
    return { ...detail, thread: { ...detail.thread, unread: 0 } };
  },

  async createBusinessThread(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "messages.use");
    moduleOn(w, "messaging");
    const db = businessesDb();
    const staff = (id: string) => {
      const m = db.members.get(id);
      return Boolean(m && m.businessId === w.b.id && m.role !== "customer" && (m.status === "active" || m.status === "on_leave"));
    };
    const ids = [...new Set(input.memberIds.filter((id) => id !== w.m.id))];
    const errors: FieldError[] = [];
    if (!["group", "channel", "direct"].includes(input.kind)) errors.push({ field: "kind", code: "invalid", message: "Choose a kind of conversation." });
    if (ids.some((id) => !staff(id))) errors.push({ field: "memberIds", code: "invalid", message: "Choose people from your team." });
    if (input.kind === "direct" && ids.length !== 1) errors.push({ field: "memberIds", code: "invalid", message: "Choose one person to message." });
    if (input.kind === "group" && (ids.length < 1 || ids.length > 100)) errors.push({ field: "memberIds", code: "invalid", message: "Add at least one person." });
    if (input.kind !== "direct" && (!has(input.title) || input.title!.trim().length > 60)) errors.push({ field: "title", code: "required", message: "Name it (up to 60 characters)." });
    if (input.description && input.description.length > 200) errors.push({ field: "description", code: "too_long", message: "Keep the description under 200 characters." });
    if (errors.length) throw validation(errors);
    if (input.kind !== "direct" && !w.perms.includes("team.manage") && !w.perms.includes("workspace.manage")) throw forbidden("Only managers create groups and channels. You can start a direct message.");
    return once(`thread:${key}`, () => {
      if (input.kind === "direct") {
        const existing = [...db.threads.values()].find((t) => t.businessId === w.b.id && t.kind === "direct" && t.memberIds.length === 2 && t.memberIds.includes(w.m.id) && t.memberIds.includes(ids[0]!));
        if (existing) return toThread(w, existing);
      }
      const t: StoredThread = {
        id: nextId("th"),
        businessId: w.b.id,
        title: input.kind === "direct" ? `${w.m.name} and ${memberName(ids[0])}` : input.title!.trim(),
        kind: input.kind,
        description: input.description?.trim() || undefined,
        memberIds: input.kind === "channel" ? [] : [w.m.id, ...ids],
        createdBy: w.m.id,
      };
      db.threads.set(t.id, t);
      return toThread(w, t);
    });
  },

  async sendBusinessMessage(session, businessId, threadId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "messages.use");
    moduleOn(w, "messaging");
    const t = threadIn(w, threadId);
    mustPost(w, t);
    const db = businessesDb();
    const body = (input.body ?? "").trim();
    const files = input.attachments ?? [];
    if ((!body && !files.length) || body.length > 4000) throw validation([{ field: "body", code: "required", message: "Write a message (up to 4,000 characters) or attach a file." }]);
    if (files.length > 10) throw validation([{ field: "attachments", code: "too_many", message: "Attach up to 10 files." }]);
    const reply = input.replyToId ? db.messages.find((x) => x.id === input.replyToId && x.threadId === t.id) : undefined;
    if (input.replyToId && !reply) throw validation([{ field: "replyToId", code: "invalid", message: "That message isn't in this conversation." }]);
    return once(`msg:${key}`, () => {
      const x: StoredMessage = {
        id: nextId("msg"),
        threadId: t.id,
        fromId: w.m.id,
        body,
        at: new Date().toISOString(),
        replyToId: reply?.id,
        attachments: files.map((a) => ({
          id: a.uploadId,
          name: a.name,
          url: mockUploadUrl(a.uploadId),
          kind: a.contentType.startsWith("image/") ? "image" : a.contentType.startsWith("video/") ? "video" : a.contentType.startsWith("audio/") ? "audio" : "file",
          size: a.size,
          durationSeconds: a.durationSeconds,
        })),
        reactions: new Map(),
      };
      db.messages.push(x);
      db.lastRead.set(`${w.m.id}~${t.id}`, x.at);
      return toMessage(w, x);
    });
  },

  async editBusinessMessage(session, businessId, messageId, body) {
    await delay();
    const w = who(session, businessId);
    need(w, "messages.use");
    moduleOn(w, "messaging");
    const { x } = messageIn(w, messageId);
    if (x.fromId !== w.m.id || x.deleted || x.pollId) throw forbidden("You can only edit your own messages.");
    if (!has(body) || body.trim().length > 4000) throw validation([{ field: "body", code: "required", message: "Write a message (up to 4,000 characters)." }]);
    x.body = body.trim();
    x.editedAt = new Date().toISOString();
    return toMessage(w, x);
  },

  async deleteBusinessMessage(session, businessId, messageId) {
    await delay();
    const w = who(session, businessId);
    need(w, "messages.use");
    moduleOn(w, "messaging");
    const { x } = messageIn(w, messageId);
    if (x.fromId !== w.m.id && !w.perms.includes("workspace.manage")) throw forbidden("You can only delete your own messages.");
    x.deleted = true;
    x.body = "";
    x.attachments = [];
    x.reactions = new Map();
  },

  async reactBusinessMessage(session, businessId, messageId, emoji) {
    await delay();
    const w = who(session, businessId);
    need(w, "messages.use");
    moduleOn(w, "messaging");
    const { x } = messageIn(w, messageId);
    if (x.deleted) throw problem(409, "message_deleted", "Message deleted", "You can't react to a deleted message.");
    if (!emoji || emoji.length > 16) throw validation([{ field: "emoji", code: "invalid", message: "Choose an emoji." }]);
    const set = x.reactions.get(emoji) ?? new Set<string>();
    if (set.has(w.m.id)) set.delete(w.m.id);
    else set.add(w.m.id);
    x.reactions.set(emoji, set);
    return toMessage(w, x);
  },

  async createBusinessPoll(session, businessId, threadId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "messages.use");
    moduleOn(w, "messaging");
    const t = threadIn(w, threadId);
    mustPost(w, t);
    const options = input.options.map((o) => o.trim()).filter(Boolean);
    const errors: FieldError[] = [];
    if (!has(input.question) || input.question.trim().length > 140) errors.push({ field: "question", code: "required", message: "Ask a question (up to 140 characters)." });
    if (options.length < 2 || options.length > 10 || options.some((o) => o.length > 80)) errors.push({ field: "options", code: "invalid", message: "Give 2 to 10 options, each under 80 characters." });
    else if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) errors.push({ field: "options", code: "duplicate", message: "Each option must be different." });
    if (errors.length) throw validation(errors);
    return once(`poll:${key}`, () => {
      const db = businessesDb();
      const pollId = nextId("poll");
      db.polls.set(pollId, { id: pollId, question: input.question.trim(), options: options.map((label, i) => ({ id: `${pollId}_o${i}`, label })), multiple: input.multiple, closed: false, votes: new Map() });
      const x: StoredMessage = { id: nextId("msg"), threadId: t.id, fromId: w.m.id, body: "", at: new Date().toISOString(), attachments: [], pollId, reactions: new Map() };
      db.messages.push(x);
      return toMessage(w, x);
    });
  },

  async voteBusinessPoll(session, businessId, pollId, optionIds) {
    await delay();
    const w = who(session, businessId);
    need(w, "messages.use");
    moduleOn(w, "messaging");
    const db = businessesDb();
    const x = db.messages.find((m) => m.pollId === pollId);
    const p = db.polls.get(pollId);
    if (!x || !p) throw notFound();
    threadIn(w, x.threadId);
    if (p.closed) throw problem(409, "poll_closed", "Poll closed", "This poll is closed.");
    const ids = [...new Set(optionIds)];
    if (!ids.length || ids.some((id) => !p.options.some((o) => o.id === id)) || (!p.multiple && ids.length !== 1)) throw validation([{ field: "optionIds", code: "invalid", message: p.multiple ? "Choose at least one option." : "Choose one option." }]);
    p.votes.set(w.m.id, ids);
    return toMessage(w, x);
  },
};
