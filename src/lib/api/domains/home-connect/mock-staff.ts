// HomeConnect staff workspace mock (STF-01…06, staff side of HCL-05 and HCL-08). Staff see only their own schedule,
// attendance, leave and recognition, and the records assigned to them (rule 5). One employer at a time, except the
// work calendar and recognition, which can show every employer.
import "server-only";
import { delay } from "../../mock/core";
import { store } from "../../mock/store";
import { standalone } from "../../mock/standalone";
import { notFound, problem, validation } from "../../errors";
import type { StoredAttendance } from "../../mock/seeds/home-connect";
import { addDays } from "@/components/shared/data/calendar-utils";
import type { HomeConnectApi } from "./contract";
import { leaveDto, listSummary, recognitionDto, seriesOf } from "./mock-dto";
import { runTick, runTransition } from "./mock-household";
import { checkWeekStart, mealPlanDto } from "./mock-home";
import {
  checklistOf,
  emitHc,
  employmentOf,
  hcAt,
  hcDb,
  leaveOn,
  nextId,
  nowIso,
  occurrenceDate,
  occurrencesBetween,
  once,
  personRef,
  requireStaffPermission,
  revisionAt,
  runOf,
  scheduleOn,
  setRunTick,
  staffWho,
  taskOf,
  type StaffWho,
  type Viewer,
} from "./mock-shared";
import type { Employer, Occurrence, StaffCalendarItem } from "./types";

const viewer = (w: StaffWho): Viewer => ({ kind: "staff", personId: w.personId });
// A standalone household has no house number: staff screens show its name instead (see houseLabel in labels.ts).
const houseOf = (householdId: string) => store().households.find((h) => h.id === householdId)?.houseNumber ?? standalone()?.name(householdId) ?? "";

function todayRecord(staffId: string, date: string): StoredAttendance | undefined {
  return [...hcDb().attendance.values()].find((a) => a.staffId === staffId && a.date === date);
}

function myOccurrences(w: StaffWho, householdId: string, from: string, to: string): Occurrence[] {
  return occurrencesBetween(householdId, from, to, viewer(w)).filter((o) => o.assignee.id === w.personId);
}

export const hcStaffMock: Pick<
  HomeConnectApi,
  | "staffEmployers"
  | "staffWorkspace"
  | "staffCheckIn"
  | "staffCheckOut"
  | "staffTickChecklist"
  | "staffCalendar"
  | "staffLeave"
  | "staffRequestLeave"
  | "staffCancelLeave"
  | "staffTasks"
  | "staffTask"
  | "staffTransition"
  | "staffTickTaskItem"
  | "staffMealPlan"
  | "staffRecognition"
> = {
  async staffEmployers(session, campId) {
    await delay();
    const w = staffWho(session, campId);
    const items: Employer[] = w.employments.map((s) => {
      const h = store().households.find((x) => x.id === s.householdId)!;
      return {
        householdId: s.householdId,
        houseNumber: h.houseNumber,
        adults: h.adultIds.map((id) => ({ id, name: store().people.find((p) => p.id === id)?.name ?? "Household member" })),
        employment: { jobRole: s.employment.jobRole, jobTitle: s.employment.jobTitle, status: s.status, permissions: s.employment.permissions, endDate: s.employment.endDate },
      };
    });
    // Ended employments come back with status "ended" so the workspace can explain why a household is gone.
    for (const s of w.ended)
      if (!items.some((i) => i.householdId === s.householdId))
        items.push({ householdId: s.householdId, houseNumber: houseOf(s.householdId), adults: [], employment: { jobRole: s.employment.jobRole, status: "ended", permissions: [], endDate: s.employment.endDate } });
    return { items };
  },

  async staffWorkspace(session, campId, householdId) {
    await delay();
    const w = staffWho(session, campId);
    const s = employmentOf(w, householdId);
    const db = hcDb();
    const rec = todayRecord(s.id, w.today);
    const leave = leaveOn(householdId, w.personId, w.today);
    const onLeave = leave?.status === "approved";
    const checklists = [...db.checklists.values()]
      .filter((c) => c.householdId === householdId && !c.archivedAt)
      .map((c) => ({ c, run: runOf(c, w.today) }))
      .filter(({ run }) => run.status === "scheduled" && run.assignee.id === w.personId)
      .map(({ c, run }) => ({ id: c.id, title: revisionAt(c, w.today).title, run }));
    const due = myOccurrences(w, householdId, addDays(w.today, -7), w.today).filter((o) => o.status === "overdue" || (o.dueDate === w.today && o.status !== "skipped"));
    const shopping = [...db.lists.values()].filter((l) => l.householdId === householdId && l.shopperId === w.personId && (l.status === "assigned" || l.status === "shopping" || l.status === "purchased")).map(listSummary);
    return {
      household: { id: householdId, houseNumber: houseOf(householdId) },
      date: w.today,
      schedule: scheduleOn(s.schedule, w.today),
      attendance: { recordId: rec?.id, status: rec?.checkOutAt ? "checked_out" : rec?.checkInAt ? "checked_in" : onLeave ? "on_leave" : scheduleOn(s.schedule, w.today) ? "not_checked_in" : "not_scheduled", checkInAt: rec?.checkInAt, checkOutAt: rec?.checkOutAt },
      onLeave,
      checklists,
      dueToday: due.sort((a, b) => Number(b.status === "overdue") - Number(a.status === "overdue")).slice(0, 5),
      shopping,
      permissions: s.employment.permissions,
    };
  },

  async staffCheckIn(session, campId, input, key) {
    await delay();
    const w = staffWho(session, campId);
    return once(key, () => {
      const s = employmentOf(w, input.householdId);
      const date = input.clientAt ? new Intl.DateTimeFormat("en-CA", { timeZone: w.tz }).format(new Date(input.clientAt)) : w.today;
      const leave = leaveOn(input.householdId, w.personId, date);
      if (leave?.status === "approved" && leave.partOfDay === "full") throw problem(409, "on_leave", "On leave", "You're on approved leave that day, so the check-in wasn't recorded. Ask your employer if plans changed.");
      const existing = todayRecord(s.id, date);
      if (existing?.checkInAt) {
        const t = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: w.tz }).format(new Date(existing.checkInAt));
        throw problem(409, "already_checked_in", "Already checked in", `You're already checked in since ${t}.`, { current: { recordId: existing.id, status: existing.checkOutAt ? "checked_out" : "checked_in", checkInAt: existing.checkInAt } });
      }
      const note = input.note?.trim();
      if (!scheduleOn(s.schedule, date) && !note) throw problem(422, "note_required", "Add a note", "Add a short note about why you're working today.", { errors: [{ field: "note", code: "required", message: "Add a short note about why you're working today." }] });
      if (note && note.length > 200) throw validation([{ field: "note", code: "length", message: "Keep the note under 200 characters." }]);
      const rec: StoredAttendance = existing ?? { id: nextId("att"), staffId: s.id, householdId: s.householdId, date, corrections: [], version: 1 };
      rec.checkInAt = nowIso();
      rec.clientCheckInAt = input.clientAt || rec.checkInAt;
      rec.note = note || rec.note;
      rec.version += existing ? 1 : 0;
      hcDb().attendance.set(rec.id, rec);
      emitHc(campId, s.householdId, "checkin.updated", { recordId: rec.id, status: "checked_in", staffIds: [w.personId] });
      return { recordId: rec.id, status: "checked_in" as const, checkInAt: rec.checkInAt, clientAt: rec.clientCheckInAt };
    });
  },

  async staffCheckOut(session, campId, input, key) {
    await delay();
    const w = staffWho(session, campId);
    return once(key, () => {
      const s = employmentOf(w, input.householdId);
      const date = input.clientAt ? new Intl.DateTimeFormat("en-CA", { timeZone: w.tz }).format(new Date(input.clientAt)) : w.today;
      const rec = todayRecord(s.id, date);
      if (!rec?.checkInAt) throw problem(409, "not_checked_in", "Not checked in", "You haven't checked in today, so there's nothing to check out of.");
      if (rec.checkOutAt) {
        const t = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: w.tz }).format(new Date(rec.checkOutAt));
        throw problem(409, "conflict", "Already checked out", `You already checked out at ${t}.`);
      }
      rec.checkOutAt = nowIso();
      rec.clientCheckOutAt = input.clientAt || rec.checkOutAt;
      if (input.note?.trim()) rec.note = [rec.note, input.note.trim()].filter(Boolean).join(" · ");
      rec.version += 1;
      emitHc(campId, s.householdId, "checkin.updated", { recordId: rec.id, status: "checked_out", staffIds: [w.personId] });
      return { recordId: rec.id, status: "checked_out" as const, checkOutAt: rec.checkOutAt, clientAt: rec.clientCheckOutAt };
    });
  },

  async staffTickChecklist(session, campId, checklistId, date, itemId, input, key) {
    await delay();
    const w = staffWho(session, campId);
    return once(key, () => {
      const c = hcDb().checklists.get(checklistId);
      if (!c || !w.employments.some((e) => e.householdId === c.householdId)) throw notFound();
      checklistOf(c.householdId, checklistId);
      if (c.archivedAt) throw problem(409, "conflict", "Archived", "This checklist was archived. It's no longer on your list.");
      if (runOf(c, date).assignee.id !== w.personId) throw problem(409, "conflict", "Reassigned", "This checklist was reassigned. It's no longer on your list.");
      const out = setRunTick(c, date, itemId, input.done, w.personId);
      emitHc(campId, c.householdId, "checklist.run.updated", { checklistId: c.id, date, staffIds: [w.personId] });
      return out;
    });
  },

  async staffCalendar(session, campId, query) {
    await delay();
    const w = staffWho(session, campId);
    const days = Math.round((new Date(`${query.to}T12:00:00Z`).getTime() - new Date(`${query.from}T12:00:00Z`).getTime()) / 86_400_000);
    if (days < 0 || days > 62) throw validation([{ field: "range", code: "range", message: "Choose up to 62 days." }]);
    const employments = query.householdId ? [employmentOf(w, query.householdId)] : w.employments;
    const db = hcDb();
    const items: StaffCalendarItem[] = [];
    for (const s of employments) {
      const house = houseOf(s.householdId);
      const leaves = [...db.leave.values()].filter((l) => l.staffId === s.id && (l.status === "approved" || l.status === "pending") && l.endDate >= query.from && l.startDate <= query.to);
      for (let d = query.from; d <= query.to; d = addDays(d, 1)) {
        const sched = scheduleOn(s.schedule, d);
        const approved = leaves.find((l) => l.status === "approved" && l.startDate <= d && l.endDate >= d && l.partOfDay === "full");
        if (sched && !approved) items.push({ id: `work~${s.id}~${d}`, kind: "work", date: d, start: hcAt(s.householdId, d, sched.start), end: hcAt(s.householdId, d, sched.end), title: `Work, House ${house}`, householdId: s.householdId, houseNumber: house, ref: { type: "schedule", id: s.id } });
        for (const l of leaves)
          if (l.startDate <= d && l.endDate >= d)
            items.push({ id: `leave~${l.id}~${d}`, kind: l.status === "approved" ? "leave" : "leave_pending", date: d, start: hcAt(s.householdId, d, l.partOfDay === "afternoon" ? "13:00" : "08:00"), end: hcAt(s.householdId, d, l.partOfDay === "morning" ? "12:00" : "17:00"), title: l.status === "approved" ? "Leave" : "Leave requested", status: l.status, householdId: s.householdId, houseNumber: house, ref: { type: "leave", id: l.id } });
      }
      for (const o of myOccurrences(w, s.householdId, query.from, query.to)) {
        const time = o.dueTime ?? "09:00";
        const start = hcAt(s.householdId, o.dueDate, time);
        items.push({ id: `task~${o.id}`, kind: "task", date: o.dueDate, start, end: new Date(new Date(start).getTime() + 30 * 60_000).toISOString(), title: o.title, status: o.status, householdId: s.householdId, houseNumber: house, ref: { type: "task", id: o.taskId, occurrenceId: o.id } });
      }
      for (const l of db.lists.values())
        if (l.householdId === s.householdId && l.shopperId === w.personId && l.dueDate >= query.from && l.dueDate <= query.to && l.status !== "reconciled")
          items.push({ id: `list~${l.id}`, kind: "shopping", date: l.dueDate, start: hcAt(s.householdId, l.dueDate, "11:00"), end: hcAt(s.householdId, l.dueDate, "12:00"), title: `Shopping: ${l.title}`, status: l.status, householdId: s.householdId, houseNumber: house, ref: { type: "list", id: l.id } });
    }
    return { items: items.sort((a, b) => a.start.localeCompare(b.start)) };
  },

  async staffLeave(session, campId, householdId) {
    await delay();
    const w = staffWho(session, campId);
    const s = employmentOf(w, householdId);
    return { items: [...hcDb().leave.values()].filter((l) => l.staffId === s.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(leaveDto) };
  },

  async staffRequestLeave(session, campId, input, key) {
    await delay();
    const w = staffWho(session, campId);
    return once(key, () => {
      const errs: { field: string; code: string; message: string }[] = [];
      if (!input.householdId) errs.push({ field: "householdId", code: "required", message: "Choose who you're asking." });
      if (!["annual", "sick", "unpaid", "other"].includes(input.type)) errs.push({ field: "type", code: "required", message: "Choose a type of leave." });
      const earliest = input.type === "sick" ? addDays(w.today, -7) : w.today;
      const len = input.startDate && input.endDate ? Math.round((new Date(`${input.endDate}T12:00:00Z`).getTime() - new Date(`${input.startDate}T12:00:00Z`).getTime()) / 86_400_000) + 1 : 0;
      if (!input.startDate || !input.endDate || input.endDate < input.startDate || input.startDate < earliest || len > 60) errs.push({ field: "dates", code: "range", message: "Choose dates up to 60 days long, starting today or later." });
      if (input.startDate === input.endDate && !["full", "morning", "afternoon"].includes(input.partOfDay)) errs.push({ field: "partOfDay", code: "required", message: "Choose full day, morning or afternoon." });
      if (input.type === "other" && !input.reason?.trim()) errs.push({ field: "reason", code: "required", message: "Tell your employer why, in under 300 characters." });
      if ((input.reason ?? "").length > 300) errs.push({ field: "reason", code: "length", message: "Tell your employer why, in under 300 characters." });
      if (errs.length) throw validation(errs);
      const s = employmentOf(w, input.householdId);
      const db = hcDb();
      const overlap = [...db.leave.values()].some((l) => l.staffId === s.id && (l.status === "pending" || l.status === "approved") && l.startDate <= input.endDate && l.endDate >= input.startDate);
      if (overlap) throw problem(409, "leave_overlap", "Overlapping leave", "You already asked for leave on some of these days.", { errors: [{ field: "dates", code: "leave_overlap", message: "You already asked for leave on some of these days." }] });
      const id = nextId("lv");
      db.leave.set(id, { id, staffId: s.id, householdId: s.householdId, type: input.type, startDate: input.startDate, endDate: input.endDate, partOfDay: input.startDate === input.endDate ? input.partOfDay : "full", reason: input.reason?.trim() || undefined, status: "pending", createdAt: nowIso(), version: 1 });
      emitHc(campId, s.householdId, "leave.updated", { leaveId: id, status: "pending", staffIds: [w.personId] });
      return leaveDto(db.leave.get(id)!);
    });
  },

  async staffCancelLeave(session, campId, leaveId, key) {
    await delay();
    const w = staffWho(session, campId);
    return once(key, () => {
      const l = hcDb().leave.get(leaveId);
      const s = l ? hcDb().staff.get(l.staffId) : undefined;
      if (!l || !s || s.personId !== w.personId || !w.employments.includes(s)) throw notFound();
      if (l.status !== "pending") throw problem(409, "already_decided", "Already decided", "Your employer already decided this request.", { current: leaveDto(l) });
      l.status = "cancelled";
      l.decidedAt = nowIso();
      l.decidedBy = w.name;
      l.version += 1;
      emitHc(campId, s.householdId, "leave.updated", { leaveId: l.id, status: "cancelled", staffIds: [w.personId] });
      return leaveDto(l);
    });
  },

  async staffTasks(session, campId, householdId, view) {
    await delay();
    const w = staffWho(session, campId);
    employmentOf(w, householdId);
    let items: Occurrence[];
    if (view === "today") items = myOccurrences(w, householdId, addDays(w.today, -7), w.today).filter((o) => o.status === "overdue" || o.dueDate === w.today);
    else if (view === "upcoming") items = myOccurrences(w, householdId, addDays(w.today, 1), addDays(w.today, 14));
    else items = myOccurrences(w, householdId, addDays(w.today, -30), w.today).filter((o) => ["awaiting_verification", "completed", "verified"].includes(o.status)).reverse();
    if (view === "today") items.sort((a, b) => Number(b.status === "overdue") - Number(a.status === "overdue"));
    return { items };
  },

  async staffTask(session, campId, taskId, occurrenceId) {
    await delay();
    const w = staffWho(session, campId);
    const t = hcDb().tasks.get(taskId);
    if (!t || !w.employments.some((e) => e.householdId === t.householdId)) throw notFound();
    taskOf(t.householdId, taskId);
    const mine = myOccurrences(w, t.householdId, addDays(w.today, -60), addDays(w.today, 60)).filter((o) => o.taskId === t.id);
    let occ: Occurrence | undefined;
    if (occurrenceId) {
      occurrenceDate(t, occurrenceId);
      occ = mine.find((o) => o.id === occurrenceId);
    } else occ = mine.find((o) => o.dueDate >= w.today) ?? mine.at(-1);
    // Not assigned to me (or reassigned away): not found, which renders "You don't have access to this page".
    if (!occ) throw notFound();
    const { version: _v, ...task } = seriesOf(t);
    void _v;
    return {
      task: { ...task, version: 0 },
      occurrence: occ,
      previous: mine.filter((o) => o.dueDate < occ.dueDate).slice(-10).reverse(),
      next: mine.filter((o) => o.dueDate > occ.dueDate).slice(0, 10),
      viewer: "staff",
      household: { houseNumber: houseOf(t.householdId) },
      createdBy: personRef(t.householdId, t.createdById),
    };
  },

  async staffTransition(session, campId, taskId, occurrenceId, input, key) {
    await delay();
    const w = staffWho(session, campId);
    return once(key, () => {
      const t = hcDb().tasks.get(taskId);
      if (!t || !w.employments.some((e) => e.householdId === t.householdId)) throw notFound();
      if (input.action !== "start" && input.action !== "complete") throw problem(403, "forbidden", "Not allowed", "Only your employer can do that.");
      return runTransition(campId, t, occurrenceDate(t, occurrenceId), viewer(w), input.action, input.note, input.clientAt);
    });
  },

  async staffTickTaskItem(session, campId, taskId, occurrenceId, itemId, input, key) {
    await delay();
    const w = staffWho(session, campId);
    return once(key, () => {
      const t = hcDb().tasks.get(taskId);
      if (!t || !w.employments.some((e) => e.householdId === t.householdId)) throw notFound();
      return runTick(campId, t, occurrenceDate(t, occurrenceId), viewer(w), itemId, input.done, input.clientAt);
    });
  },

  async staffMealPlan(session, campId, weekStart, householdId) {
    await delay();
    const w = staffWho(session, campId);
    const s = employmentOf(w, householdId);
    requireStaffPermission(s, "view_meal_plan", "see the meal plan");
    checkWeekStart(weekStart);
    const plan = mealPlanDto(householdId, weekStart, true);
    return { ...plan, version: 0 };
  },

  async staffRecognition(session, campId, householdId) {
    await delay();
    const w = staffWho(session, campId);
    const ids = householdId ? [employmentOf(w, householdId).id] : [...w.employments, ...w.ended].map((s) => s.id);
    return { items: [...hcDb().recognition.values()].filter((r) => ids.includes(r.staffId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(recognitionDto) };
  },
};

