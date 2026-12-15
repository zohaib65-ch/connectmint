// HomeConnect household-side mock: dashboard, people and staff (HCL-01…03), tasks (HCL-04/05), checklists and
// templates (HCL-06). Contributors are refused Manager-only writes with 403 forbidden (rule 3).
import "server-only";
import { delay } from "../../mock/core";
import { standalone } from "../../mock/standalone";
import { store } from "../../mock/store";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { occId, type StoredChecklist, type StoredStaff, type StoredTask } from "../../mock/seeds/home-connect";
import { addDays } from "@/components/shared/data/calendar-utils";
import type { HomeConnectApi } from "./contract";
import { checklistDto, groceryDto, leaveDto, listSummary, peopleOf, recognitionDto, seriesOf, staffProfile, templateDto } from "./mock-dto";
import {
  activeStaff,
  checklistOf,
  datesInRange,
  emitHc,
  fmtDay,
  hcDb,
  hcToday,
  hcWeekStart,
  householdAdults,
  householdWho,
  leaveOn,
  nextId,
  nowIso,
  occurrenceDate,
  occurrenceOf,
  occurrencesBetween,
  once,
  outsideHours,
  personRef,
  requireAssignable,
  requireManager,
  runOf,
  scheduleOn,
  setRunTick,
  staffRecordFor,
  taskOf,
  weekdayOf,
  type HouseholdWho,
  type Viewer,
} from "./mock-shared";
import type { ChecklistInput, EmploymentInput, LeaveRule, Occurrence, Recurrence, ScheduleDay, StaffOnDuty, TaskInput, TransitionAction } from "./types";

const viewerOf = (w: HouseholdWho): Viewer => ({ kind: "household", personId: w.personId, role: w.role });
const stale = (current: unknown, what = "This record") => problem(412, "version_mismatch", "Changed by someone else", `${what} changed since you opened it. Review the latest version and try again.`, { current });
const bad = (field: string, message: string) => validation([{ field, code: "invalid", message }]);
/** M3: a task's property must be one of the standalone household's properties; camp households have none. */
function propertyFor(w: HouseholdWho, propertyId: string | undefined): string | undefined {
  if (!propertyId) return undefined;
  if (!w.standalone || !standalone()?.properties(w.householdId).includes(propertyId)) throw bad("propertyId", "Choose one of your properties.");
  return propertyId;
}
const WEEKDAY_LONG: Record<string, string> = { mon: "Mondays", tue: "Tuesdays", wed: "Wednesdays", thu: "Thursdays", fri: "Fridays", sat: "Saturdays", sun: "Sundays" };

// ---- Validation shared by tasks and checklists -----------------------------------------------------------------

export function checkRecurrence(r: Recurrence, today: string, prefix = "recurrence", allowPastStart = false) {
  const errs: { field: string; code: string; message: string }[] = [];
  if (!r.startDate) errs.push({ field: `${prefix}.startDate`, code: "required", message: "Choose a start date." });
  else if (!allowPastStart && r.startDate < today) errs.push({ field: `${prefix}.startDate`, code: "past", message: "Choose today or a later date." });
  if (["weekly", "weekdays", "biweekly"].includes(r.type) && !r.weekdays?.length) errs.push({ field: `${prefix}.weekdays`, code: "required", message: "Choose at least one weekday." });
  if (r.type === "custom" && (!r.interval || r.interval < 1 || !r.unit)) errs.push({ field: `${prefix}.interval`, code: "min", message: "Enter an interval of 1 or more." });
  if (r.endDate && r.startDate && r.endDate <= r.startDate) errs.push({ field: `${prefix}.endDate`, code: "after_start", message: "End date must be after the start date." });
  if (r.count !== undefined && (r.count < 1 || r.count > 365)) errs.push({ field: `${prefix}.count`, code: "range", message: "Enter between 1 and 365 times." });
  if (r.dueTime && !/^\d\d:(00|15|30|45)$/.test(r.dueTime)) errs.push({ field: `${prefix}.dueTime`, code: "slot", message: "Choose a time from the list." });
  if (errs.length) throw validation(errs);
}

export function checkLeaveRule(householdId: string, assigneeId: string, r: Recurrence, rule: LeaveRule | undefined) {
  if (r.type === "one_time") return;
  if (!rule) throw bad("leaveRule.mode", "Choose what happens on leave days.");
  if (rule.mode === "reassign") {
    if (!rule.fallbackPersonId || rule.fallbackPersonId === assigneeId) throw bad("leaveRule.fallbackPersonId", "Choose someone other than the assignee.");
    requireAssignable(householdId, rule.fallbackPersonId, "leaveRule.fallbackPersonId");
  }
}

function checkTask(w: HouseholdWho, input: TaskInput, allowPastStart = false) {
  const errs: { field: string; code: string; message: string }[] = [];
  const title = input.title?.trim() ?? "";
  if (title.length < 2 || title.length > 80) errs.push({ field: "title", code: "length", message: "Enter a task title of 2 to 80 characters." });
  if ((input.details ?? "").length > 1000) errs.push({ field: "details", code: "length", message: "Keep details under 1,000 characters." });
  if (!input.assigneeId) errs.push({ field: "assigneeId", code: "required", message: "Choose who does this task." });
  if (errs.length) throw validation(errs);
  requireAssignable(w.householdId, input.assigneeId);
  checkRecurrence(input.recurrence, w.today, "recurrence", allowPastStart);
  checkLeaveRule(w.householdId, input.assigneeId, input.recurrence, input.leaveRule);
  if (input.checklistTemplateId) {
    const t = hcDb().templates.get(input.checklistTemplateId);
    if (!t || t.archivedAt || (t.householdId && t.householdId !== w.householdId)) throw bad("checklistTemplateId", "Choose a checklist from the list.");
  }
}

function outsideHoursProblem(w: HouseholdWho, input: TaskInput) {
  if (input.acknowledgeOutsideHours) return;
  const s = staffRecordFor(w.householdId, input.assigneeId);
  if (!s || !input.recurrence.dueTime) return;
  const from = input.recurrence.startDate > w.today ? input.recurrence.startDate : w.today;
  const hits = outsideHours(s.schedule, input.recurrence, from, addDays(from, 27));
  if (!hits.length) return;
  const day = WEEKDAY_LONG[weekdayOf(hits[0]!)] ?? "that day";
  throw problem(409, "outside_working_hours", "Outside working hours", `This time is outside ${s.name.split(" ")[0]}'s working hours on ${day}.`, { current: { dates: hits.slice(0, 5) } });
}

// ---- Transitions (shared with the staff side) ------------------------------------------------------------------

export function ensureState(t: StoredTask, date: string, occ: Occurrence) {
  const db = hcDb();
  const key = occId(t.id, date);
  let st = db.occStates.get(key);
  if (!st) {
    st = { timeline: [], ticks: {}, version: 1 };
    db.occStates.set(key, st);
  }
  // Lock a leave reassignment the first time someone acts on the occurrence.
  if (!st.assigneeId && occ.assignee.id !== t.assigneeId) st.assigneeId = occ.assignee.id;
  return st;
}

function changedCopy(occ: Occurrence): string {
  const last = [...occ.timeline].reverse().find((e) => e.actor);
  const verb: Record<string, string> = { verified: "verified it", completed: "completed it", skipped: "skipped it", reassigned: "reassigned it", started: "started it", sent_back: "sent it back" };
  if (!last) return "This task changed while you were away. Review it and try again.";
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(last.at));
  return `This task changed while you were away: ${last.actor} ${verb[last.stage] ?? "updated it"} at ${time}.`;
}

export function runTransition(campId: string, t: StoredTask, date: string, viewer: Viewer, action: TransitionAction, note?: string, clientAt?: string): Occurrence {
  const occ = occurrenceOf(t, date, viewer);
  if (!occ.allowedActions.includes(action)) {
    if (viewer.kind === "household" && viewer.role === "contributor" && ["verify", "send_back", "skip"].includes(action)) throw forbidden(action === "verify" ? "Only household managers can verify tasks." : "Only household managers can change this task.");
    throw conflict("invalid_transition", changedCopy(occ), occ);
  }
  if (action === "complete" && occ.checklist?.items.some((i) => i.required && !i.done)) throw conflict("checklist_incomplete", "Tick the required checklist items first.", occ);
  if (action === "send_back" && ((note ?? "").trim().length < 3 || (note ?? "").length > 500)) throw bad("note", "Tell them what needs redoing, in 3 to 500 characters.");
  if (action === "skip" && ((note ?? "").trim().length < 3 || (note ?? "").length > 300)) throw bad("note", "Enter a reason of 3 to 300 characters.");
  const st = ensureState(t, date, occ);
  const at = clientAt ?? nowIso();
  if (action === "start") {
    st.status = "in_progress";
    st.timeline.push({ stage: "started", actor: viewer.personId, at });
  } else if (action === "complete") {
    if (!st.timeline.some((e) => e.stage === "started")) st.timeline.push({ stage: "started", actor: viewer.personId, at });
    st.status = t.requiresVerification ? "awaiting_verification" : "completed";
    st.timeline.push({ stage: "completed", actor: viewer.personId, at });
  } else if (action === "verify") {
    st.status = "verified";
    st.timeline.push({ stage: "verified", actor: viewer.personId, at });
  } else if (action === "send_back") {
    st.status = "in_progress";
    st.timeline.push({ stage: "sent_back", actor: viewer.personId, at, note: note?.trim() });
  } else {
    st.status = "skipped";
    st.timeline.push({ stage: "skipped", actor: viewer.personId, at, note: note?.trim() });
  }
  st.version += 1;
  const after = occurrenceOf(t, date, viewer);
  emitHc(campId, t.householdId, "task.updated", { taskId: t.id, occurrenceId: after.id, status: after.status, staffIds: [after.assignee.id] });
  return after;
}

export function runTick(campId: string, t: StoredTask, date: string, viewer: Viewer, itemId: string, done: boolean, clientAt: string): Occurrence {
  const occ = occurrenceOf(t, date, viewer);
  if (!occ.checklist?.items.some((i) => i.id === itemId)) throw notFound();
  if (!occ.allowedActions.includes("tick")) throw conflict("invalid_transition", occ.status === "verified" ? "This task is already verified." : changedCopy(occ), occ);
  const st = ensureState(t, date, occ);
  st.ticks[itemId] = { done, at: clientAt || nowIso(), by: viewer.personId };
  if (done && !st.status) {
    st.status = "in_progress";
    st.timeline.push({ stage: "started", actor: viewer.personId, at: clientAt || nowIso() });
  }
  st.version += 1;
  const after = occurrenceOf(t, date, viewer);
  emitHc(campId, t.householdId, "task.updated", { taskId: t.id, occurrenceId: after.id, status: after.status, staffIds: [after.assignee.id] });
  return after;
}

// ---- Schedules and employment ----------------------------------------------------------------------------------

export function checkSchedule(days: ScheduleDay[]) {
  if (!days.length) throw bad("schedule.days", "Choose at least one working day.");
  const errs = days.flatMap((d, i) => (!d.start || !d.end ? [{ field: `schedule.days.${i}.end`, code: "required", message: "Enter a start and end time." }] : d.end <= d.start ? [{ field: `schedule.days.${i}.end`, code: "after", message: "End time must be after start time." }] : []));
  if (errs.length) throw validation(errs);
}
function checkEmployment(e: Partial<EmploymentInput>, full: boolean) {
  const errs: { field: string; code: string; message: string }[] = [];
  if (full && !e.jobRole) errs.push({ field: "employment.jobRole", code: "required", message: "Choose a job role." });
  if (e.jobRole === "other" && ((e.jobTitle ?? "").trim().length < 2 || (e.jobTitle ?? "").length > 60)) errs.push({ field: "employment.jobTitle", code: "length", message: "Enter a job title of 2 to 60 characters." });
  if (full && !e.employmentType) errs.push({ field: "employment.employmentType", code: "required", message: "Choose an employment type." });
  if (full && !e.startDate) errs.push({ field: "employment.startDate", code: "required", message: "Enter a start date." });
  if (e.pay) {
    if (!(e.pay.amount.amountMinor > 0)) errs.push({ field: "employment.pay.amount", code: "min", message: "Enter an amount above zero, or leave pay empty." });
    if (!e.pay.frequency) errs.push({ field: "employment.pay.frequency", code: "required", message: "Choose how often pay is due." });
  }
  if (errs.length) throw validation(errs);
}

function staffOf(w: HouseholdWho, staffId: string): StoredStaff {
  const s = hcDb().staff.get(staffId) ?? staffRecordFor(w.householdId, staffId);
  if (!s || s.householdId !== w.householdId) throw notFound();
  return s;
}
function addHistory(s: StoredStaff, actor: string, action: string, detail?: string) {
  s.history.unshift({ id: nextId("aud"), at: nowIso(), actor, action, detail });
}

// ---- Checklists ------------------------------------------------------------------------------------------------

function checkChecklist(w: HouseholdWho, input: ChecklistInput, needsAssignee: boolean, allowPastStart = false) {
  const errs: { field: string; code: string; message: string }[] = [];
  const title = input.title?.trim() ?? "";
  if (title.length < 2 || title.length > 80) errs.push({ field: "title", code: "length", message: "Enter a title of 2 to 80 characters." });
  if (!input.items?.length) errs.push({ field: "items", code: "required", message: "Add at least one item." });
  if ((input.items?.length ?? 0) > 50) errs.push({ field: "items", code: "max", message: "Keep the checklist to 50 items or fewer." });
  const seen = new Set<string>();
  input.items?.forEach((it, i) => {
    const label = it.label.trim();
    if (!label) errs.push({ field: `items.${i}.label`, code: "required", message: "Enter the item, or remove the row." });
    else if (label.length > 120) errs.push({ field: `items.${i}.label`, code: "length", message: "Keep each item under 120 characters." });
    else if (seen.has(label.toLowerCase())) errs.push({ field: `items.${i}.label`, code: "duplicate", message: "This item is already on the list." });
    seen.add(label.toLowerCase());
  });
  if (needsAssignee && !input.assigneeId) errs.push({ field: "assigneeId", code: "required", message: "Choose who does this checklist." });
  if (errs.length) throw validation(errs);
  if (needsAssignee) {
    requireAssignable(w.householdId, input.assigneeId);
    checkRecurrence(input.recurrence, w.today, "recurrence", allowPastStart);
    checkLeaveRule(w.householdId, input.assigneeId, input.recurrence, input.leaveRule);
  }
}

// ---- Handlers --------------------------------------------------------------------------------------------------

export const hcHouseholdMock: Pick<
  HomeConnectApi,
  | "hcSummary"
  | "hcPeople"
  | "hcPerson"
  | "hcStaffHistory"
  | "hcUpdateMemberRole"
  | "hcStaffCandidates"
  | "hcAddStaff"
  | "hcUpdateEmployment"
  | "hcUpdateSchedule"
  | "hcEndEmployment"
  | "hcResendInvitation"
  | "hcOccurrences"
  | "hcTaskSeries"
  | "hcCreateTask"
  | "hcTask"
  | "hcUpdateTask"
  | "hcTransition"
  | "hcTickTaskItem"
  | "hcReassign"
  | "hcArchiveTask"
  | "hcRestoreTask"
  | "hcChecklists"
  | "hcCreateChecklist"
  | "hcChecklist"
  | "hcUpdateChecklist"
  | "hcArchiveChecklist"
  | "hcTickChecklist"
  | "hcTemplates"
  | "hcCreateTemplate"
  | "hcUpdateTemplate"
  | "hcArchiveTemplate"
> = {
  async hcSummary(session, campId) {
    await delay();
    const w = householdWho(session, campId);
    const db = hcDb();
    const v = viewerOf(w);
    const today = occurrencesBetween(w.householdId, w.today, w.today, v);
    const recent = occurrencesBetween(w.householdId, addDays(w.today, -14), w.today, v);
    const staff: StaffOnDuty[] = activeStaff(w.householdId).map((s) => {
      const pid = s.personId ?? s.id;
      const sched = scheduleOn(s.schedule, w.today);
      const rec = [...db.attendance.values()].find((a) => a.staffId === s.id && a.date === w.today);
      const leave = leaveOn(w.householdId, pid, w.today);
      const attendance = rec?.checkOutAt ? "checked_out" : rec?.checkInAt ? "checked_in" : leave?.status === "approved" ? "on_leave" : sched ? "not_checked_in" : "not_scheduled";
      return { person: personRef(w.householdId, pid), jobRole: s.employment.jobRole, jobTitle: s.employment.jobTitle, scheduledToday: sched, attendance, checkedInAt: rec?.checkInAt, checkedOutAt: rec?.checkOutAt };
    });
    const toReview = [...db.groceries.values()].filter((g) => g.householdId === w.householdId && g.status === "requested").map(groceryDto);
    const activeLists = [...db.lists.values()].filter((l) => l.householdId === w.householdId && l.status !== "reconciled").map(listSummary);
    const leavePending = w.manager ? [...db.leave.values()].filter((l) => l.householdId === w.householdId && l.status === "pending").map(leaveDto) : [];
    const ws = hcWeekStart(w.today);
    const week = db.meals.get(`${w.householdId}~${ws}`)?.entries ?? [];
    const recentRecognition = [...db.recognition.values()].filter((r) => r.householdId === w.householdId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3).map(recognitionDto);
    const suggestions = w.premium ? [...db.suggestions.values()].filter((s) => s.householdId === w.householdId && s.state === "open").map(({ householdId: _h, state: _s, ...x }) => (void _h, void _s, x)) : [];
    const openRepairs = [...db.houseRequests.values()].filter((h) => h.householdId === w.householdId && (h.status === "open" || h.status === "in_progress")).length;
    return {
      household: { houseNumber: w.houseNumber },
      viewerRole: w.role,
      viewerId: w.personId,
      date: w.today,
      weekStart: ws,
      counts: {
        dueToday: today.filter((o) => o.status !== "skipped").length,
        awaitingVerification: recent.filter((o) => o.status === "awaiting_verification").length,
        overdue: recent.filter((o) => o.status === "overdue").length,
        groceryToReview: w.manager ? toReview.length : undefined,
        leavePending: w.manager ? leavePending.length : undefined,
        openRepairs,
      },
      today,
      staff,
      members: peopleOf(w.householdId),
      groceries: { toReview, activeLists },
      leavePending,
      mealsToday: week.filter((e) => e.date === w.today && e.title).map((e) => ({ meal: e.meal, title: e.title! })),
      week,
      recentRecognition,
      assistant: { plan: w.premium ? "premium" : "locked", suggestions },
    };
  },

  async hcPeople(session, campId, query = {}) {
    await delay();
    const w = householdWho(session, campId);
    let items = peopleOf(w.householdId);
    if (query.kind) items = items.filter((p) => p.kind === query.kind);
    if (query.status) items = items.filter((p) => p.status === query.status);
    return { items };
  },

  async hcPerson(session, campId, personId) {
    await delay();
    const w = householdWho(session, campId);
    const adultIds = householdAdults(w.householdId);
    if (adultIds.includes(personId)) {
      const db = hcDb();
      const m = db.members.get(`${w.householdId}~${personId}`) ?? { role: "manager" as const, version: 1 };
      const p = store().people.find((x) => x.id === personId)!;
      const managerCount = adultIds.filter((id) => (db.members.get(`${w.householdId}~${id}`)?.role ?? "manager") === "manager").length;
      return { kind: "member", person: personRef(w.householdId, personId), homeConnectRole: m.role, email: p.directoryVisible || personId === w.personId ? p.email : undefined, isSelf: personId === w.personId, managerCount, version: m.version };
    }
    return staffProfile(staffOf(w, personId), w.manager);
  },

  async hcStaffHistory(session, campId, staffId) {
    await delay();
    const w = householdWho(session, campId);
    return { items: staffOf(w, staffId).history };
  },

  async hcUpdateMemberRole(session, campId, personId, role, ifMatch) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, "change HomeConnect roles");
    // Standalone households change family roles in Members (M3), not here.
    if (w.standalone) throw forbidden("Change family roles in Members.");
    const h = store().households.find((x) => x.id === w.householdId)!;
    if (!h.adultIds.includes(personId)) throw notFound();
    const db = hcDb();
    const key = `${w.householdId}~${personId}`;
    const m = db.members.get(key) ?? { householdId: w.householdId, personId, role: "manager" as const, version: 1 };
    if (m.version !== ifMatch) throw stale(await hcHouseholdMock.hcPerson(session, campId, personId), "This profile");
    const managers = h.adultIds.filter((id) => (db.members.get(`${w.householdId}~${id}`)?.role ?? "manager") === "manager");
    if (role === "contributor" && m.role === "manager" && managers.length <= 1)
      throw problem(409, "last_manager", "Last manager", "Your household needs at least one manager. Make someone else a manager first.", { errors: [{ field: "homeConnectRole", code: "last_manager", message: "Your household needs at least one manager. Make someone else a manager first." }] });
    db.members.set(key, { ...m, role, version: m.version + 1 });
    return hcHouseholdMock.hcPerson(session, campId, personId);
  },

  async hcStaffCandidates(session, campId, q) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, "add staff");
    const term = q.trim().toLowerCase();
    if (term.length < 2) return { items: [] };
    const { hcCandidates } = await import("@/demo-data/home-connect");
    return { items: hcCandidates.filter((c) => c.campId === campId && c.name.toLowerCase().includes(term)).map(({ campId: _c, ...c }) => (void _c, c)) };
  },

  async hcAddStaff(session, campId, input, key) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, "add staff");
    return once(key, async () => {
      const errs: { field: string; code: string; message: string }[] = [];
      if (!input.source) errs.push({ field: "source", code: "required", message: "Choose how to add this person." });
      if (input.source !== "invite" && !input.staffUserId && !input.listingId) errs.push({ field: "candidate", code: "required", message: "Search for and choose a staff member." });
      if (input.source === "invite") {
        const name = input.invite?.name?.trim() ?? "";
        if (name.length < 2 || name.length > 80) errs.push({ field: "invite.name", code: "length", message: "Enter their full name." });
        if (!input.invite?.email && !input.invite?.phone) errs.push({ field: "invite.email", code: "required", message: "Enter an email address or a phone number." });
        if (input.invite?.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.invite.email)) errs.push({ field: "invite.email", code: "email", message: "Enter an email address like name@example.com." });
        if (input.invite?.phone && !/^\+[1-9]\d{7,14}$/.test(input.invite.phone.replace(/[\s-]/g, ""))) errs.push({ field: "invite.phone", code: "phone", message: "Enter a phone number with the country code." });
      }
      if (errs.length) throw validation(errs);
      checkEmployment(input.employment, true);
      checkSchedule(input.schedule.days);
      const db = hcDb();
      const { hcCandidates } = await import("@/demo-data/home-connect");
      const cand = hcCandidates.find((c) => c.campId === campId && ((input.staffUserId && c.staffUserId === input.staffUserId) || (input.listingId && c.listingId === input.listingId)));
      if (input.source !== "invite" && !cand) throw bad("candidate", "Search for and choose a staff member.");
      const name = input.source === "invite" ? input.invite!.name.trim() : cand!.name;
      const personId = input.source === "account" ? cand!.staffUserId : undefined;
      const dup = [...db.staff.values()].find((s) => s.householdId === w.householdId && s.status !== "ended" && ((personId && s.personId === personId) || s.name.toLowerCase() === name.toLowerCase()));
      if (dup) throw problem(409, "duplicate", "Already added", `${dup.name} already works for your household.`, { current: { personId: dup.personId ?? dup.id } });
      const id = nextId("stf");
      const s: StoredStaff = {
        id,
        householdId: w.householdId,
        personId,
        name,
        status: personId ? "active" : "invited",
        login: personId ? { state: "active" } : { state: "invited", via: input.invite?.phone && !input.invite.email ? "phone" : "email", invitedAt: nowIso() },
        invite: personId ? undefined : { name, email: input.invite?.email, phone: input.invite?.phone },
        employment: { ...input.employment, jobTitle: input.employment.jobRole === "other" ? input.employment.jobTitle : undefined },
        schedule: input.schedule.days,
        history: [],
        lastInviteAt: personId ? undefined : nowIso(),
        version: 1,
      };
      addHistory(s, w.name, personId ? "Staff added" : "Invitation sent", `Starts ${fmtDay(s.employment.startDate)} as ${s.employment.jobTitle ?? s.employment.jobRole}`);
      db.staff.set(id, s);
      if (personId) {
        const p = store().people.find((x) => x.id === personId);
        const m = p?.memberships.find((x) => x.campId === campId);
        if (m) m.employerHouseholdIds = [...new Set([...(m.employerHouseholdIds ?? []), w.householdId])];
      }
      return staffProfile(s, true);
    });
  },

  async hcUpdateEmployment(session, campId, staffId, employment, ifMatch) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, "change employment details");
    const s = staffOf(w, staffId);
    if (s.status === "ended") throw problem(409, "staff_inactive", "Employment ended", `${s.name}'s employment has ended.`);
    if (s.version !== ifMatch) throw stale(staffProfile(s, true), "This profile");
    checkEmployment({ ...s.employment, ...employment }, true);
    const before = s.employment;
    s.employment = { ...s.employment, ...employment, jobTitle: (employment.jobRole ?? before.jobRole) === "other" ? (employment.jobTitle ?? before.jobTitle) : undefined };
    s.version += 1;
    const changes = [before.jobRole !== s.employment.jobRole ? "job role" : "", before.employmentType !== s.employment.employmentType ? "employment type" : "", JSON.stringify(before.pay) !== JSON.stringify(s.employment.pay) ? "pay" : "", before.permissions.join() !== s.employment.permissions.join() ? "what they may do" : ""].filter(Boolean);
    addHistory(s, w.name, "Employment details changed", changes.length ? `Changed ${changes.join(", ")}` : undefined);
    return staffProfile(s, true);
  },

  async hcUpdateSchedule(session, campId, staffId, days, ifMatch) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, "change schedules");
    const s = staffOf(w, staffId);
    if (s.status === "ended") throw problem(409, "staff_inactive", "Employment ended", `${s.name}'s employment has ended.`);
    if (s.version !== ifMatch) throw stale(staffProfile(s, true), "This profile");
    checkSchedule(days);
    s.schedule = days;
    s.version += 1;
    addHistory(s, w.name, "Schedule changed", days.map((d) => `${d.weekday} ${d.start}–${d.end}`).join(", "));
    const pid = s.personId ?? s.id;
    const out: { taskId: string; occurrenceId: string; dueDate: string; dueTime: string; title: string }[] = [];
    for (const t of hcDb().tasks.values())
      if (t.householdId === w.householdId && t.assigneeId === pid && !t.archivedAt && t.recurrence.dueTime)
        for (const d of outsideHours(days, t.recurrence, w.today, addDays(w.today, 27))) out.push({ taskId: t.id, occurrenceId: occId(t.id, d), dueDate: d, dueTime: t.recurrence.dueTime, title: t.title });
    return { profile: staffProfile(s, true), outsideHours: out };
  },

  async hcEndEmployment(session, campId, staffId, input, key) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, "end employment");
    return once(key, () => {
      const s = staffOf(w, staffId);
      if (s.status === "ended" || s.employment.endDate) throw problem(409, "conflict", "Already ended", `This employment already ended on ${fmtDay(s.employment.endDate ?? w.today)}.`, { current: staffProfile(s, true) });
      if (!input.endDate) throw bad("endDate", "Enter an end date.");
      if (input.endDate < s.employment.startDate) throw bad("endDate", "End date can't be before the start date.");
      if ((input.reason ?? "").length > 500) throw bad("reason", "Keep the reason under 500 characters.");
      s.employment = { ...s.employment, endDate: input.endDate, endReason: input.reason?.trim() || undefined };
      if (input.endDate <= w.today || s.status === "invited") {
        s.status = "ended";
        const p = s.personId ? store().people.find((x) => x.id === s.personId) : undefined;
        const m = p?.memberships.find((x) => x.campId === campId);
        if (m) m.employerHouseholdIds = (m.employerHouseholdIds ?? []).filter((id) => id !== w.householdId);
      }
      s.version += 1;
      addHistory(s, w.name, "Employment ended", `From ${fmtDay(input.endDate)}${input.reason ? `: ${input.reason.trim()}` : ""}`);
      return staffProfile(s, true);
    });
  },

  async hcResendInvitation(session, campId, staffId) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, "resend invitations");
    const s = staffOf(w, staffId);
    if (s.status !== "invited") throw problem(409, "conflict", "Not invited", "This person already has an account.");
    if (s.lastInviteAt && Date.now() - new Date(s.lastInviteAt).getTime() < 10 * 60_000) throw problem(429, "rate_limited", "Too soon", "You can resend again in 10 minutes.");
    s.lastInviteAt = nowIso();
    s.login = { ...s.login, invitedAt: s.lastInviteAt };
    addHistory(s, w.name, "Invitation resent");
  },

  // ---- Tasks ----
  async hcOccurrences(session, campId, query) {
    await delay();
    const w = householdWho(session, campId);
    const v = viewerOf(w);
    const filter = (t: StoredTask) => !query.recurrence || t.recurrence.type === query.recurrence;
    let items =
      query.view === "today"
        ? occurrencesBetween(w.householdId, addDays(w.today, -7), w.today, v, filter).filter((o) => o.dueDate === w.today || o.status === "overdue")
        : query.view === "upcoming"
          ? occurrencesBetween(w.householdId, addDays(w.today, 1), addDays(w.today, 14), v, filter)
          : occurrencesBetween(w.householdId, addDays(w.today, -30), w.today, v, filter).filter((o) => o.status === "awaiting_verification");
    if (query.assigneeId) items = items.filter((o) => o.assignee.id === query.assigneeId);
    if (query.status) items = items.filter((o) => o.status === query.status);
    if (query.propertyId) items = items.filter((o) => o.propertyId === query.propertyId);
    return { items };
  },

  async hcTaskSeries(session, campId, query) {
    await delay();
    const w = householdWho(session, campId);
    let rows = [...hcDb().tasks.values()].filter((t) => t.householdId === w.householdId && (query.view === "archived" ? Boolean(t.archivedAt) : !t.archivedAt));
    if (query.assigneeId) rows = rows.filter((t) => t.assigneeId === query.assigneeId);
    if (query.recurrence) rows = rows.filter((t) => t.recurrence.type === query.recurrence);
    if (query.propertyId) rows = rows.filter((t) => t.propertyId === query.propertyId);
    const items = rows.map(seriesOf).sort((a, b) => (a.nextDue ?? "9999").localeCompare(b.nextDue ?? "9999") || a.title.localeCompare(b.title));
    const page = Math.max(1, query.page ?? 1);
    const pageSize = query.pageSize ?? 20;
    return { items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length, page, pageSize };
  },

  async hcCreateTask(session, campId, input, key) {
    await delay();
    const w = householdWho(session, campId);
    return once(key, () => {
      checkTask(w, input);
      outsideHoursProblem(w, input);
      const id = nextId("tsk");
      const t: StoredTask = {
        id,
        householdId: w.householdId,
        title: input.title.trim(),
        details: input.details?.trim() || undefined,
        assigneeId: input.assigneeId,
        recurrence: input.recurrence,
        leaveRule: input.recurrence.type === "one_time" ? undefined : input.leaveRule,
        requiresVerification: input.requiresVerification,
        checklistTemplateId: input.checklistTemplateId,
        propertyId: propertyFor(w, input.propertyId),
        createdById: w.personId,
        createdAt: nowIso(),
        version: 1,
      };
      hcDb().tasks.set(id, t);
      const first = datesInRange(t.recurrence, w.today, addDays(w.today, 400))[0];
      emitHc(campId, w.householdId, "task.updated", { taskId: id, status: "assigned", staffIds: [t.assigneeId] });
      return { task: seriesOf(t), firstOccurrence: first ? occurrenceOf(t, first, viewerOf(w)) : undefined };
    });
  },

  async hcTask(session, campId, taskId, occurrenceId) {
    await delay();
    const w = householdWho(session, campId);
    const t = taskOf(w.householdId, taskId);
    const v = viewerOf(w);
    const past = occurrencesBetween(w.householdId, addDays(w.today, -120), addDays(w.today, -1), v, (x) => x.id === t.id);
    const future = occurrencesBetween(w.householdId, w.today, addDays(w.today, 120), v, (x) => x.id === t.id);
    const date = occurrenceId ? occurrenceDate(t, occurrenceId) : (future[0]?.dueDate ?? past.at(-1)?.dueDate);
    if (!date) throw notFound();
    const occurrence = occurrenceOf(t, date, v);
    return {
      task: seriesOf(t),
      occurrence,
      previous: past.filter((o) => o.dueDate < date).slice(-10).reverse(),
      next: future.filter((o) => o.dueDate > date).slice(0, 10),
      viewer: "household",
      viewerRole: w.role,
      household: { houseNumber: w.houseNumber },
      createdBy: personRef(w.householdId, t.createdById),
    };
  },

  async hcUpdateTask(session, campId, taskId, patch, ifMatch) {
    await delay();
    const w = householdWho(session, campId);
    const t = taskOf(w.householdId, taskId);
    if (!w.manager && t.createdById !== w.personId) throw forbidden("Only household managers or the person who added this task can edit it.");
    if (t.archivedAt) throw conflict("invalid_transition", "This task is archived. Restore it before editing.");
    if (t.version !== ifMatch) throw stale(await hcHouseholdMock.hcTask(session, campId, taskId, patch.occurrenceId), "This task");
    const date = occurrenceDate(t, patch.occurrenceId);
    const merged: TaskInput = {
      title: patch.title ?? t.title,
      details: patch.details ?? t.details,
      assigneeId: patch.assigneeId ?? t.assigneeId,
      recurrence: patch.recurrence ?? t.recurrence,
      leaveRule: patch.leaveRule ?? t.leaveRule,
      requiresVerification: patch.requiresVerification ?? t.requiresVerification,
      checklistTemplateId: patch.checklistTemplateId ?? t.checklistTemplateId,
      acknowledgeOutsideHours: patch.acknowledgeOutsideHours,
      propertyId: patch.propertyId !== undefined ? propertyFor(w, patch.propertyId) : t.propertyId,
    };
    if (patch.scope === "this") {
      const occ = occurrenceOf(t, date, viewerOf(w));
      const st = ensureState(t, date, occ);
      if (patch.title) st.title = patch.title.trim();
      if (patch.recurrence?.dueTime !== undefined) st.dueTime = patch.recurrence.dueTime;
      if (patch.assigneeId && patch.assigneeId !== occ.assignee.id) {
        requireAssignable(w.householdId, patch.assigneeId);
        st.assigneeId = patch.assigneeId;
        st.timeline.push({ stage: "reassigned", actor: w.personId, at: nowIso(), note: `Reassigned to ${personRef(w.householdId, patch.assigneeId).name}` });
      }
      st.version += 1;
      t.version += 1;
      emitHc(campId, w.householdId, "task.updated", { taskId: t.id, occurrenceId: occId(t.id, date), staffIds: [patch.assigneeId ?? occ.assignee.id] });
      return hcHouseholdMock.hcTask(session, campId, t.id, occId(t.id, date));
    }
    checkTask(w, merged, true);
    outsideHoursProblem(w, { ...merged, recurrence: { ...merged.recurrence, startDate: date > merged.recurrence.startDate ? date : merged.recurrence.startDate } });
    const hasPast = datesInRange(t.recurrence, t.recurrence.startDate, addDays(date, -1)).length > 0;
    if (!hasPast) {
      Object.assign(t, { title: merged.title.trim(), details: merged.details?.trim() || undefined, assigneeId: merged.assigneeId, recurrence: merged.recurrence, leaveRule: merged.recurrence.type === "one_time" ? undefined : merged.leaveRule, requiresVerification: merged.requiresVerification, checklistTemplateId: merged.checklistTemplateId, propertyId: merged.propertyId });
      t.version += 1;
      emitHc(campId, w.householdId, "task.updated", { taskId: t.id, staffIds: [t.assigneeId] });
      return hcHouseholdMock.hcTask(session, campId, t.id, datesInRange(t.recurrence, date, addDays(date, 400))[0] ? occId(t.id, datesInRange(t.recurrence, date, addDays(date, 400))[0]!) : undefined);
    }
    // "This and future": end the old series the day before and continue as a new series, so past records stay as they were.
    t.recurrence = { ...t.recurrence, endDate: addDays(date, -1), count: undefined };
    t.version += 1;
    const id = nextId("tsk");
    const start = merged.recurrence.startDate > date ? merged.recurrence.startDate : date;
    const n: StoredTask = { ...t, id, title: merged.title.trim(), details: merged.details?.trim() || undefined, assigneeId: merged.assigneeId, recurrence: { ...merged.recurrence, startDate: start, endDate: patch.recurrence?.endDate }, leaveRule: merged.leaveRule, requiresVerification: merged.requiresVerification, checklistTemplateId: merged.checklistTemplateId, propertyId: merged.propertyId, createdAt: nowIso(), version: 1 };
    hcDb().tasks.set(id, n);
    emitHc(campId, w.householdId, "task.updated", { taskId: id, staffIds: [n.assigneeId, t.assigneeId] });
    const first = datesInRange(n.recurrence, start, addDays(start, 400))[0];
    return hcHouseholdMock.hcTask(session, campId, id, first ? occId(id, first) : undefined);
  },

  async hcTransition(session, campId, taskId, occurrenceId, input, key) {
    await delay();
    const w = householdWho(session, campId);
    return once(key, () => {
      const t = taskOf(w.householdId, taskId);
      return runTransition(campId, t, occurrenceDate(t, occurrenceId), viewerOf(w), input.action, input.note, input.clientAt);
    });
  },

  async hcTickTaskItem(session, campId, taskId, occurrenceId, itemId, input, key) {
    await delay();
    const w = householdWho(session, campId);
    return once(key, () => {
      const t = taskOf(w.householdId, taskId);
      return runTick(campId, t, occurrenceDate(t, occurrenceId), viewerOf(w), itemId, input.done, input.clientAt);
    });
  },

  async hcReassign(session, campId, taskId, occurrenceId, input, key) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, "reassign tasks");
    return once(key, () => {
      const t = taskOf(w.householdId, taskId);
      const date = occurrenceDate(t, occurrenceId);
      const occ = occurrenceOf(t, date, viewerOf(w));
      if (!occ.allowedActions.includes("reassign")) throw conflict("invalid_transition", changedCopy(occ), occ);
      if (!input.assigneeId || input.assigneeId === occ.assignee.id) throw bad("assigneeId", "Choose someone other than the current assignee.");
      if (!input.scope) throw bad("scope", "Choose which occurrences to change.");
      requireAssignable(w.householdId, input.assigneeId);
      const st = ensureState(t, date, occ);
      st.assigneeId = input.assigneeId;
      st.timeline.push({ stage: "reassigned", actor: w.personId, at: nowIso(), note: `Reassigned to ${personRef(w.householdId, input.assigneeId).name}${input.scope === "future" ? " from now on" : ""}` });
      st.version += 1;
      if (input.scope === "future") {
        if (t.leaveRule?.fallbackPersonId === input.assigneeId) t.leaveRule = { mode: "skip" };
        t.assigneeId = input.assigneeId;
        t.version += 1;
      }
      const after = occurrenceOf(t, date, viewerOf(w));
      emitHc(campId, w.householdId, "task.updated", { taskId: t.id, occurrenceId: after.id, staffIds: [input.assigneeId, occ.assignee.id] });
      return after;
    });
  },

  async hcArchiveTask(session, campId, taskId, key) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, "archive tasks");
    return once(key, () => {
      const t = taskOf(w.householdId, taskId);
      if (t.archivedAt) throw problem(409, "conflict", "Already archived", "This task is already archived.");
      t.archivedAt = nowIso();
      t.version += 1;
      emitHc(campId, w.householdId, "task.updated", { taskId: t.id, status: "archived", staffIds: [t.assigneeId] });
      return seriesOf(t);
    });
  },

  async hcRestoreTask(session, campId, taskId, key) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, "restore tasks");
    return once(key, () => {
      const t = taskOf(w.householdId, taskId);
      if (!t.archivedAt) throw problem(409, "conflict", "Not archived", "This task isn't archived.");
      t.archivedAt = undefined;
      t.version += 1;
      emitHc(campId, w.householdId, "task.updated", { taskId: t.id, status: "assigned", staffIds: [t.assigneeId] });
      return seriesOf(t);
    });
  },

  // ---- Checklists ----
  async hcChecklists(session, campId, status) {
    await delay();
    const w = householdWho(session, campId);
    return { items: [...hcDb().checklists.values()].filter((c) => c.householdId === w.householdId && (status === "archived" ? Boolean(c.archivedAt) : !c.archivedAt)).map(checklistDto) };
  },

  async hcCreateChecklist(session, campId, input, key) {
    await delay();
    const w = householdWho(session, campId);
    return once(key, () => {
      checkChecklist(w, input, true);
      const id = nextId("cl");
      const c: StoredChecklist = {
        id,
        householdId: w.householdId,
        revisions: [{ from: input.recurrence.startDate, title: input.title.trim(), items: input.items.map((it, i) => ({ id: `${id}_i${i}`, label: it.label.trim(), required: it.required })), assigneeId: input.assigneeId, recurrence: input.recurrence, leaveRule: input.recurrence.type === "one_time" ? undefined : input.leaveRule }],
        fromTemplateId: input.fromTemplateId,
        createdById: w.personId,
        version: 1,
      };
      hcDb().checklists.set(id, c);
      emitHc(campId, w.householdId, "checklist.run.updated", { checklistId: id, staffIds: [input.assigneeId] });
      return checklistDto(c);
    });
  },

  async hcChecklist(session, campId, checklistId, date) {
    await delay();
    const w = householdWho(session, campId);
    const c = checklistOf(w.householdId, checklistId);
    return { checklist: checklistDto(c), run: runOf(c, date ?? w.today) };
  },

  async hcUpdateChecklist(session, campId, checklistId, input, ifMatch) {
    await delay();
    const w = householdWho(session, campId);
    const c = checklistOf(w.householdId, checklistId);
    if (!w.manager && c.createdById !== w.personId) throw forbidden("Only household managers or the person who made this checklist can edit it.");
    if (c.version !== ifMatch) throw stale(checklistDto(c), "This checklist");
    if (!input.effectiveFrom || input.effectiveFrom < w.today) throw bad("effectiveFrom", "Choose today or a later date.");
    checkChecklist(w, input, true, true);
    const keep = new Map(c.revisions.at(-1)!.items.map((i) => [i.label.toLowerCase(), i.id]));
    const items = input.items.map((it, i) => ({ id: it.id ?? keep.get(it.label.trim().toLowerCase()) ?? `${c.id}_r${c.version}_${i}`, label: it.label.trim(), required: it.required }));
    c.revisions = [...c.revisions.filter((r) => r.from < input.effectiveFrom), { from: input.effectiveFrom, title: input.title.trim(), items, assigneeId: input.assigneeId, recurrence: input.recurrence, leaveRule: input.recurrence.type === "one_time" ? undefined : input.leaveRule }];
    c.version += 1;
    emitHc(campId, w.householdId, "checklist.run.updated", { checklistId: c.id, staffIds: [input.assigneeId] });
    return checklistDto(c);
  },

  async hcArchiveChecklist(session, campId, checklistId, archive, key) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, archive ? "archive checklists" : "restore checklists");
    return once(key, () => {
      const c = checklistOf(w.householdId, checklistId);
      if (Boolean(c.archivedAt) === archive) throw problem(409, "conflict", "No change", archive ? "This checklist is already archived." : "This checklist isn't archived.");
      c.archivedAt = archive ? nowIso() : undefined;
      c.version += 1;
      emitHc(campId, w.householdId, "checklist.run.updated", { checklistId: c.id, staffIds: [revisionLatestAssignee(c)] });
      return checklistDto(c);
    });
  },

  async hcTickChecklist(session, campId, checklistId, date, itemId, input, key) {
    await delay();
    const w = householdWho(session, campId);
    return once(key, () => {
      const c = checklistOf(w.householdId, checklistId);
      if (c.archivedAt) throw problem(409, "conflict", "Archived", "This checklist is archived.");
      const out = setRunTick(c, date, itemId, input.done, w.personId);
      emitHc(campId, w.householdId, "checklist.run.updated", { checklistId: c.id, date, staffIds: [runOf(c, date).assignee.id] });
      return out;
    });
  },

  async hcTemplates(session, campId, status) {
    await delay();
    const w = householdWho(session, campId);
    const items = [...hcDb().templates.values()]
      .filter((t) => (!t.householdId || t.householdId === w.householdId) && (status === "archived" ? Boolean(t.archivedAt) : !t.archivedAt))
      .map((t) => templateDto(t, w.householdId))
      .sort((a, b) => (a.source === b.source ? a.title.localeCompare(b.title) : a.source === "household" ? -1 : 1));
    return { items };
  },

  async hcCreateTemplate(session, campId, input, key) {
    await delay();
    const w = householdWho(session, campId);
    return once(key, () => {
      checkChecklist(w, { ...input, assigneeId: "", recurrence: { type: "one_time", startDate: w.today } }, false);
      const id = nextId("tpl");
      const t = { id, householdId: w.householdId, title: input.title.trim(), items: input.items.map((i) => ({ label: i.label.trim(), required: i.required })), version: 1 };
      hcDb().templates.set(id, t);
      return templateDto(t, w.householdId);
    });
  },

  async hcUpdateTemplate(session, campId, templateId, input, ifMatch) {
    await delay();
    const w = householdWho(session, campId);
    const t = hcDb().templates.get(templateId);
    if (!t || (t.householdId && t.householdId !== w.householdId)) throw notFound();
    if (!t.householdId) throw forbidden("Starter templates are read only. Use the template to make your own copy.");
    if (t.version !== ifMatch) throw stale(templateDto(t, w.householdId), "This template");
    checkChecklist(w, { ...input, assigneeId: "", recurrence: { type: "one_time", startDate: w.today } }, false);
    t.title = input.title.trim();
    t.items = input.items.map((i) => ({ label: i.label.trim(), required: i.required }));
    t.version += 1;
    return templateDto(t, w.householdId);
  },

  async hcArchiveTemplate(session, campId, templateId, archive, key) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, archive ? "archive templates" : "restore templates");
    return once(key, () => {
      const t = hcDb().templates.get(templateId);
      if (!t || (t.householdId && t.householdId !== w.householdId)) throw notFound();
      if (!t.householdId) throw forbidden("Starter templates are read only.");
      if (Boolean(t.archivedAt) === archive) throw problem(409, "conflict", "No change", archive ? "This template is already archived." : "This template isn't archived.");
      t.archivedAt = archive ? nowIso() : undefined;
      t.version += 1;
      return templateDto(t, w.householdId);
    });
  },
};

function revisionLatestAssignee(c: StoredChecklist) {
  return c.revisions.at(-1)!.assigneeId;
}

export { viewerOf, stale, bad, hcToday };
