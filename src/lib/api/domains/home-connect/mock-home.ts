// HomeConnect household-side mock, part 2: meal plans (HCL-08), check-ins and leave (HCL-09), recognition (HCL-10),
// household maintenance requests and Household Assistant suggestions (both proposed; kept inside the household).
import "server-only";
import { delay } from "../../mock/core";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { occId, type StoredAttendance, type StoredGrocery, type StoredHouseRequest, type StoredMealPlan, type StoredTask } from "../../mock/seeds/home-connect";
import { addDays } from "@/components/shared/data/calendar-utils";
import type { HomeConnectApi } from "./contract";
import { attendanceDto, groceryDto, houseRequestDto, leaveDto, recognitionDto } from "./mock-dto";
import { bad, stale, viewerOf } from "./mock-household";
import {
  activeStaff,
  datesInRange,
  emitHc,
  fmtDay,
  hcDb,
  hcWeekStart,
  householdWho,
  leaveOn,
  nextId,
  nowIso,
  occurrenceOf,
  personRef,
  requireAssignable,
  requireManager,
  revisionAt,
  runOf,
  scheduleOn,
  staffRecordFor,
  type HouseholdWho,
} from "./mock-shared";
import type { GroceryItem, Ingredient, LeaveImpact, MealEntryInput, MealPlan, RecognitionKind, TaskInput } from "./types";
import { chargeAiUse } from "../ai/mock-shared";

const UNITS = ["each", "pack", "kg", "g", "l", "ml", "dozen", "bunch"];
const CATEGORIES = ["produce", "dairy", "meat_fish", "bakery", "pantry", "frozen", "household", "personal_care", "other"];

function planOf(householdId: string, weekStart: string): StoredMealPlan | undefined {
  return hcDb().meals.get(`${householdId}~${weekStart}`);
}
export function mealPlanDto(householdId: string, weekStart: string, readOnly = false): MealPlan {
  const p = planOf(householdId, weekStart);
  return p ? { weekStart, entries: [...p.entries].sort((a, b) => a.date.localeCompare(b.date)), updatedBy: p.updatedBy, updatedAt: p.updatedAt, version: p.version, readOnly } : { weekStart, entries: [], version: 0, readOnly };
}
export function checkWeekStart(weekStart: string) {
  if (!/^\d{4}-\d\d-\d\d$/.test(weekStart) || hcWeekStart(weekStart) !== weekStart) throw problem(422, "validation_failed", "Not a week start", "Choose the Monday that starts the week.");
}

/** Shared by groceries and the meal plan: an open item with the same name blocks a duplicate request. */
export function openDuplicate(householdId: string, name: string): StoredGrocery | undefined {
  const n = name.trim().toLowerCase();
  return [...hcDb().groceries.values()].find((g) => g.householdId === householdId && g.name.toLowerCase() === n && (g.status === "requested" || g.status === "approved" || g.status === "on_list"));
}

/** Synthetic rows for scheduled days without a record, so missing check-ins and leave days show in the table. */
export function attendanceRows(w: HouseholdWho, from: string, to: string, staffId?: string) {
  const db = hcDb();
  const staff = [...db.staff.values()].filter((s) => s.householdId === w.householdId && (!staffId || s.id === staffId || s.personId === staffId) && s.status !== "invited");
  const rows = [...db.attendance.values()].filter((a) => a.householdId === w.householdId && a.date >= from && a.date <= to && staff.some((s) => s.id === a.staffId));
  for (const s of staff)
    for (let d = from; d <= to && d <= w.today; d = addDays(d, 1)) {
      if (d < s.employment.startDate || (s.employment.endDate && d >= s.employment.endDate)) continue;
      if (rows.some((r) => r.staffId === s.id && r.date === d)) continue;
      const sched = scheduleOn(s.schedule, d);
      const leave = leaveOn(w.householdId, s.personId ?? s.id, d);
      if (!sched && leave?.status !== "approved") continue;
      rows.push({ id: `att~${s.id}~${d}`, staffId: s.id, householdId: w.householdId, date: d, corrections: [], version: 1 });
    }
  return rows.sort((a, b) => b.date.localeCompare(a.date) || a.staffId.localeCompare(b.staffId));
}

function impactOf(w: HouseholdWho, staffPersonId: string, from: string, to: string): LeaveImpact {
  const db = hcDb();
  const out: LeaveImpact = { occurrences: [], checklistRuns: [] };
  for (const t of db.tasks.values()) {
    if (t.householdId !== w.householdId || t.archivedAt || t.assigneeId !== staffPersonId) continue;
    for (const d of datesInRange(t.recurrence, from, to)) {
      const st = db.occStates.get(occId(t.id, d));
      if (st?.status) continue;
      const rule = t.leaveRule;
      out.occurrences.push({ taskId: t.id, occurrenceId: occId(t.id, d), title: t.title, dueDate: d, effect: rule?.mode === "skip" ? "skip" : rule?.mode === "reassign" && rule.fallbackPersonId ? "reassign" : "unassigned", reassignTo: rule?.fallbackPersonId ? personRef(w.householdId, rule.fallbackPersonId) : undefined });
    }
  }
  for (const c of db.checklists.values()) {
    if (c.householdId !== w.householdId || c.archivedAt) continue;
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const rev = revisionAt(c, d);
      if (rev.assigneeId !== staffPersonId || runOf(c, d).status === "none") continue;
      const rule = rev.leaveRule;
      out.checklistRuns.push({ checklistId: c.id, title: rev.title, date: d, effect: rule?.mode === "skip" ? "skip" : rule?.mode === "reassign" && rule.fallbackPersonId ? "reassign" : "unassigned", reassignTo: rule?.fallbackPersonId ? personRef(w.householdId, rule.fallbackPersonId) : undefined });
    }
  }
  return out;
}

export const hcHomeMock: Pick<
  HomeConnectApi,
  | "hcMealPlan"
  | "hcSaveMealPlan"
  | "hcCopyMealPlan"
  | "hcMealGroceries"
  | "hcAttendance"
  | "hcCorrectAttendance"
  | "hcLeaveRequests"
  | "hcLeaveImpact"
  | "hcDecideLeave"
  | "hcRecognition"
  | "hcGiveRecognition"
  | "hcHouseRequests"
  | "hcCreateHouseRequest"
  | "hcUpdateHouseRequest"
  | "hcAssistantDecision"
> = {
  // ---- Meal plans ----
  async hcMealPlan(session, campId, weekStart) {
    await delay();
    const w = householdWho(session, campId);
    checkWeekStart(weekStart);
    return mealPlanDto(w.householdId, weekStart);
  },

  async hcSaveMealPlan(session, campId, weekStart, entries, ifMatch) {
    await delay();
    const w = householdWho(session, campId);
    checkWeekStart(weekStart);
    const current = planOf(w.householdId, weekStart);
    if (current && current.version !== ifMatch) throw stale(mealPlanDto(w.householdId, weekStart), "This week's plan");
    const end = addDays(weekStart, 6);
    const errs: { field: string; code: string; message: string }[] = [];
    entries.forEach((e, i) => {
      if (e.date < weekStart || e.date > end) errs.push({ field: `entries.${i}.date`, code: "range", message: "Keep meals inside this week." });
      if ((e.title ?? "").length > 80) errs.push({ field: `entries.${i}.title`, code: "length", message: "Keep the dish name under 80 characters." });
      if (e.servings !== undefined && (e.servings < 1 || e.servings > 50)) errs.push({ field: `entries.${i}.servings`, code: "range", message: "Enter between 1 and 50 servings." });
      if ((e.notes ?? "").length > 300) errs.push({ field: `entries.${i}.notes`, code: "length", message: "Keep notes under 300 characters." });
    });
    if (errs.length) throw validation(errs);
    const prev = current?.entries ?? [];
    const next = entries
      .filter((e) => e.title?.trim() || e.notes?.trim())
      .map((e: MealEntryInput) => {
        const old = prev.find((p) => p.date === e.date && p.meal === e.meal);
        return { id: old?.id ?? nextId("me"), date: e.date, meal: e.meal, title: e.title?.trim() || undefined, servings: e.servings, notes: e.notes?.trim() || undefined, groceryRequested: Boolean(old?.groceryRequested && old.title === (e.title?.trim() || undefined)), ingredients: e.ingredients ?? old?.ingredients };
      });
    hcDb().meals.set(`${w.householdId}~${weekStart}`, { householdId: w.householdId, weekStart, entries: next, updatedBy: w.name, updatedAt: nowIso(), version: (current?.version ?? 0) + 1 });
    return mealPlanDto(w.householdId, weekStart);
  },

  async hcCopyMealPlan(session, campId, weekStart, sourceWeekStart, key) {
    await delay();
    const w = householdWho(session, campId);
    checkWeekStart(weekStart);
    checkWeekStart(sourceWeekStart);
    const db = hcDb();
    if (db.idempotency.has(key)) return db.idempotency.get(key) as MealPlan;
    if (planOf(w.householdId, weekStart)?.entries.length) throw conflict("conflict", "This week already has meals. Clear it before copying another week.");
    const src = planOf(w.householdId, sourceWeekStart);
    if (!src?.entries.length) throw problem(422, "validation_failed", "Nothing to copy", "Last week has no meals to copy.");
    const shift = Math.round((new Date(`${weekStart}T12:00:00Z`).getTime() - new Date(`${sourceWeekStart}T12:00:00Z`).getTime()) / 86_400_000);
    const current = planOf(w.householdId, weekStart);
    db.meals.set(`${w.householdId}~${weekStart}`, { householdId: w.householdId, weekStart, entries: src.entries.map((e) => ({ ...e, id: nextId("me"), date: addDays(e.date, shift), groceryRequested: false })), updatedBy: w.name, updatedAt: nowIso(), version: (current?.version ?? 0) + 1 });
    const out = mealPlanDto(w.householdId, weekStart);
    db.idempotency.set(key, out);
    return out;
  },

  async hcMealGroceries(session, campId, weekStart, lines, key) {
    await delay();
    const w = householdWho(session, campId);
    checkWeekStart(weekStart);
    const db = hcDb();
    if (db.idempotency.has(key)) return db.idempotency.get(key) as { items: GroceryItem[] };
    const plan = planOf(w.householdId, weekStart);
    if (!lines.length) throw bad("lines", "Add at least one ingredient.");
    const errs: { field: string; code: string; message: string }[] = [];
    lines.forEach((l: Ingredient & { entryId: string }, i) => {
      if (!plan?.entries.some((e) => e.id === l.entryId)) errs.push({ field: `lines.${i}.entryId`, code: "invalid", message: "Choose a meal from this week." });
      if (!l.name.trim() || l.name.length > 80) errs.push({ field: `lines.${i}.name`, code: "required", message: "Enter the item name." });
      if (!(l.quantity > 0) || l.quantity > 9999) errs.push({ field: `lines.${i}.quantity`, code: "min", message: "Enter a quantity above zero." });
      if (!UNITS.includes(l.unit)) errs.push({ field: `lines.${i}.unit`, code: "required", message: "Choose a unit." });
      if (!CATEGORIES.includes(l.category)) errs.push({ field: `lines.${i}.category`, code: "required", message: "Choose a category." });
      if (openDuplicate(w.householdId, l.name)) errs.push({ field: `lines.${i}.name`, code: "duplicate", message: `${l.name.trim()} is already on your grocery list.` });
    });
    if (errs.length) throw problem(errs.some((e) => e.code === "duplicate") && errs.every((e) => e.code === "duplicate") ? 409 : 422, errs.every((e) => e.code === "duplicate") ? "duplicate" : "validation_failed", "Check the ingredients", "Some ingredients couldn't be added.", { errors: errs });
    const items = lines.map((l) => {
      const entry = plan!.entries.find((e) => e.id === l.entryId)!;
      entry.groceryRequested = true;
      const g: StoredGrocery = {
        id: nextId("gi"),
        householdId: w.householdId,
        name: l.name.trim(),
        quantity: l.quantity,
        unit: l.unit,
        category: l.category,
        priority: "normal",
        mealEntry: { weekStart, date: entry.date, meal: entry.meal, title: entry.title ?? "Meal" },
        status: w.manager ? "approved" : "requested",
        requestedById: w.personId,
        requestedAt: nowIso(),
        reviewedById: w.manager ? w.personId : undefined,
        version: 1,
      };
      db.groceries.set(g.id, g);
      return groceryDto(g);
    });
    emitHc(campId, w.householdId, "grocery.item.updated", { itemIds: items.map((i) => i.id), staffIds: [] });
    const out = { items };
    db.idempotency.set(key, out);
    return out;
  },

  // ---- Attendance ----
  async hcAttendance(session, campId, query) {
    await delay();
    const w = householdWho(session, campId);
    const days = Math.round((new Date(`${query.to}T12:00:00Z`).getTime() - new Date(`${query.from}T12:00:00Z`).getTime()) / 86_400_000);
    if (!query.from || !query.to || days < 0 || days > 92) throw bad("range", "Choose a range of up to 92 days.");
    const rows = attendanceRows(w, query.from, query.to, query.staffId).map(attendanceDto);
    const page = Math.max(1, query.page ?? 1);
    const pageSize = query.pageSize ?? 20;
    return { items: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize };
  },

  async hcCorrectAttendance(session, campId, recordId, input, ifMatch, key) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, "correct check-ins");
    const db = hcDb();
    if (db.idempotency.has(key)) return db.idempotency.get(key) as ReturnType<typeof attendanceDto>;
    let rec = db.attendance.get(recordId);
    if (!rec && recordId.startsWith("att~")) {
      const [, staffId, date] = recordId.split("~");
      const s = staffId ? db.staff.get(staffId) : undefined;
      if (!s || s.householdId !== w.householdId || !date) throw notFound();
      rec = { id: nextId("att"), staffId: s.id, householdId: w.householdId, date, corrections: [], version: 1 } satisfies StoredAttendance;
      db.attendance.set(rec.id, rec);
    }
    if (!rec || rec.householdId !== w.householdId) throw notFound();
    if (rec.version !== ifMatch) throw stale(attendanceDto(rec), "This check-in");
    if (!input.checkInAt && !input.checkOutAt) throw bad("checkInAt", "Enter a check-in or check-out time.");
    const inAt = input.checkInAt ?? rec.checkInAt;
    const outAt = input.checkOutAt ?? rec.checkOutAt;
    if (inAt && outAt && outAt <= inAt) throw bad("checkOutAt", "Check-out must be after check-in.");
    if ((input.reason ?? "").trim().length < 3 || input.reason.length > 300) throw bad("reason", "Enter a reason of 3 to 300 characters.");
    rec.corrections.push({ by: w.name, at: nowIso(), before: { checkInAt: rec.checkInAt, checkOutAt: rec.checkOutAt }, after: { checkInAt: inAt, checkOutAt: outAt }, reason: input.reason.trim() });
    rec.checkInAt = inAt;
    rec.checkOutAt = outAt;
    rec.version += 1;
    const s = db.staff.get(rec.staffId)!;
    s.history.unshift({ id: nextId("aud"), at: nowIso(), actor: w.name, action: "Check-in corrected", detail: `${fmtDay(rec.date)}: ${input.reason.trim()}` });
    emitHc(campId, w.householdId, "checkin.updated", { recordId: rec.id, staffIds: [s.personId ?? s.id] });
    const out = attendanceDto(rec);
    db.idempotency.set(key, out);
    return out;
  },

  // ---- Leave ----
  async hcLeaveRequests(session, campId, status) {
    await delay();
    const w = householdWho(session, campId);
    const cutoff = addDays(w.today, -90);
    const items = [...hcDb().leave.values()]
      .filter((l) => l.householdId === w.householdId && (status === "pending" ? l.status === "pending" : l.status !== "pending" && (l.decidedAt ?? l.createdAt).slice(0, 10) >= cutoff))
      .sort((a, b) => (status === "pending" ? a.startDate.localeCompare(b.startDate) : (b.decidedAt ?? b.createdAt).localeCompare(a.decidedAt ?? a.createdAt)))
      .map(leaveDto);
    return { items };
  },

  async hcLeaveImpact(session, campId, leaveId) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, "decide leave");
    const l = hcDb().leave.get(leaveId);
    if (!l || l.householdId !== w.householdId) throw notFound();
    const s = hcDb().staff.get(l.staffId)!;
    return impactOf(w, s.personId ?? s.id, l.startDate, l.endDate);
  },

  async hcDecideLeave(session, campId, leaveId, input, ifMatch, key) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, "decide leave");
    const db = hcDb();
    if (db.idempotency.has(key)) return db.idempotency.get(key) as ReturnType<typeof leaveDto>;
    const l = db.leave.get(leaveId);
    if (!l || l.householdId !== w.householdId) throw notFound();
    const s = db.staff.get(l.staffId)!;
    if (l.status !== "pending") {
      const first = s.name.split(" ")[0];
      throw problem(409, "already_decided", "Already decided", l.status === "cancelled" ? `${first} cancelled this request. There's nothing to decide.` : `This request was already ${l.status} by ${l.decidedBy ?? "someone else"}.`, { current: leaveDto(l) });
    }
    if (l.version !== ifMatch) throw stale(leaveDto(l), "This leave request");
    if (input.decision !== "approve" && input.decision !== "decline") throw bad("decision", "Choose approve or decline.");
    const reason = input.reason?.trim();
    if (input.decision === "decline" && (!reason || reason.length < 3 || reason.length > 300)) throw bad("reason", `Tell ${s.name.split(" ")[0]} why, in 3 to 300 characters.`);
    if (reason && reason.length > 300) throw bad("reason", "Keep the reason under 300 characters.");
    l.status = input.decision === "approve" ? "approved" : "declined";
    l.decidedBy = w.name;
    l.decidedAt = nowIso();
    l.decisionReason = reason || undefined;
    l.version += 1;
    s.history.unshift({ id: nextId("aud"), at: nowIso(), actor: w.name, action: input.decision === "approve" ? "Leave approved" : "Leave declined", detail: `${l.type}, ${fmtDay(l.startDate)}${l.endDate !== l.startDate ? ` to ${fmtDay(l.endDate)}` : ""}` });
    emitHc(campId, w.householdId, "leave.updated", { leaveId: l.id, status: l.status, staffIds: [s.personId ?? s.id] });
    const out = leaveDto(l);
    db.idempotency.set(key, out);
    return out;
  },

  // ---- Recognition ----
  async hcRecognition(session, campId, staffId) {
    await delay();
    const w = householdWho(session, campId);
    const s = staffId ? staffRecordFor(w.householdId, staffId) : undefined;
    if (staffId && !s) throw notFound();
    return { items: [...hcDb().recognition.values()].filter((r) => r.householdId === w.householdId && (!s || r.staffId === s.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(recognitionDto) };
  },

  async hcGiveRecognition(session, campId, input, key) {
    await delay();
    const w = householdWho(session, campId);
    const db = hcDb();
    if (db.idempotency.has(key)) return db.idempotency.get(key) as ReturnType<typeof recognitionDto>;
    const errs: { field: string; code: string; message: string }[] = [];
    if (!input.staffId) errs.push({ field: "staffId", code: "required", message: "Choose who you're recognising." });
    if (!["thank_you", "above_and_beyond", "milestone"].includes(input.kind as RecognitionKind)) errs.push({ field: "kind", code: "required", message: "Choose a kind of recognition." });
    if ((input.message ?? "").trim().length < 3 || input.message.length > 500) errs.push({ field: "message", code: "length", message: "Write a message of 3 to 500 characters." });
    if (errs.length) throw validation(errs);
    const s = staffRecordFor(w.householdId, input.staffId);
    if (!s) throw notFound();
    if (!activeStaff(w.householdId).includes(s)) throw problem(409, "staff_inactive", "No longer employed", `${s.name.split(" ")[0]} no longer works for your household, so they can't receive recognition.`);
    const id = nextId("rec");
    db.recognition.set(id, { id, staffId: s.id, householdId: w.householdId, kind: input.kind, message: input.message.trim(), givenById: w.personId, createdAt: nowIso() });
    emitHc(campId, w.householdId, "recognition.created", { recognitionId: id, staffIds: [s.personId ?? s.id] });
    const out = recognitionDto(db.recognition.get(id)!);
    db.idempotency.set(key, out);
    return out;
  },

  // ---- Household maintenance requests ----
  async hcHouseRequests(session, campId, status = "all") {
    await delay();
    const w = householdWho(session, campId);
    return {
      items: [...hcDb().houseRequests.values()]
        .filter((h) => h.householdId === w.householdId && (status === "all" || h.status === status))
        .sort((a, b) => Number(a.status === "done" || a.status === "cancelled") - Number(b.status === "done" || b.status === "cancelled") || b.updatedAt.localeCompare(a.updatedAt))
        .map(houseRequestDto),
    };
  },

  async hcCreateHouseRequest(session, campId, input, key) {
    await delay();
    const w = householdWho(session, campId);
    const db = hcDb();
    if (db.idempotency.has(key)) return db.idempotency.get(key) as ReturnType<typeof houseRequestDto>;
    const errs: { field: string; code: string; message: string }[] = [];
    if ((input.title ?? "").trim().length < 3 || input.title.length > 100) errs.push({ field: "title", code: "length", message: "Describe the problem in 3 to 100 characters." });
    if ((input.details ?? "").length > 1000) errs.push({ field: "details", code: "length", message: "Keep details under 1,000 characters." });
    if (!input.area) errs.push({ field: "area", code: "required", message: "Choose where in the home." });
    if (errs.length) throw validation(errs);
    if (input.assigneeId) requireAssignable(w.householdId, input.assigneeId);
    const id = nextId("hr");
    const rec: StoredHouseRequest = { id, householdId: w.householdId, title: input.title.trim(), details: input.details?.trim() || undefined, area: input.area, priority: input.priority ?? "normal", status: input.assigneeId ? "in_progress" : "open", assigneeId: input.assigneeId, reportedById: w.personId, createdAt: nowIso(), updatedAt: nowIso(), notes: [], version: 1 };
    db.houseRequests.set(id, rec);
    const out = houseRequestDto(rec);
    db.idempotency.set(key, out);
    return out;
  },

  async hcUpdateHouseRequest(session, campId, requestId, input, ifMatch) {
    await delay();
    const w = householdWho(session, campId);
    const rec = hcDb().houseRequests.get(requestId);
    if (!rec || rec.householdId !== w.householdId) throw notFound();
    if (!w.manager && rec.reportedById !== w.personId) throw forbidden("Only household managers or the person who reported this can change it.");
    if (rec.version !== ifMatch) throw stale(houseRequestDto(rec), "This request");
    if (input.note !== undefined && (input.note.trim().length < 1 || input.note.length > 500)) throw bad("note", "Keep the note under 500 characters.");
    if (input.assigneeId) requireAssignable(w.householdId, input.assigneeId);
    if (input.assigneeId !== undefined) rec.assigneeId = input.assigneeId ?? undefined;
    if (input.status) rec.status = input.status;
    else if (input.assigneeId && rec.status === "open") rec.status = "in_progress";
    if (input.note?.trim()) rec.notes.push({ id: nextId("hrn"), by: w.personId, at: nowIso(), text: input.note.trim() });
    rec.updatedAt = nowIso();
    rec.version += 1;
    return houseRequestDto(rec);
  },

  // ---- Household Assistant ----
  async hcAssistantDecision(session, campId, suggestionId, decision, key) {
    await delay();
    const w = householdWho(session, campId);
    if (!w.premium) throw problem(423, "plan_locked", "Premium feature", "Household Assistant is part of the Premium plan.", { feature: "ai" } as never);
    const db = hcDb();
    // Shared Connect AI allowance (batch 9). A standalone household's AI comes with its own plan.
    if (decision === "accept" && !db.idempotency.has(key) && !w.standalone) chargeAiUse(campId);
    if (db.idempotency.has(key)) return db.idempotency.get(key) as { suggestion: never; result?: string };
    const sg = db.suggestions.get(suggestionId);
    if (!sg || sg.householdId !== w.householdId) throw notFound();
    if (sg.state !== "open") throw problem(409, "already_decided", "Already handled", "Someone already handled this suggestion.");
    let result: string | undefined;
    if (decision === "accept") {
      const staff = activeStaff(w.householdId)[0];
      if (sg.kind === "add_task" && staff) {
        const id = nextId("tsk");
        const next = datesInRange({ type: "weekly", weekdays: ["sat"], startDate: w.today }, w.today, addDays(w.today, 7))[0] ?? w.today;
        const input: TaskInput = { title: "Clean the fridge", assigneeId: staff.personId ?? staff.id, recurrence: { type: "weekly", weekdays: ["sat"], startDate: next, dueTime: "15:00" }, leaveRule: { mode: "skip" }, requiresVerification: false };
        const t: StoredTask = { id, householdId: w.householdId, title: input.title, assigneeId: input.assigneeId, recurrence: input.recurrence, leaveRule: input.leaveRule, requiresVerification: false, createdById: w.personId, createdAt: nowIso(), version: 1 };
        db.tasks.set(id, t);
        void occurrenceOf(t, next, viewerOf(w));
        result = `Task added: Clean the fridge, every Saturday for ${staff.name.split(" ")[0]}.`;
      } else if (sg.kind === "grocery") {
        const dup = openDuplicate(w.householdId, "Oats");
        if (!dup) {
          const g: StoredGrocery = { id: nextId("gi"), householdId: w.householdId, name: "Oats", quantity: 1, unit: "kg", category: "pantry", priority: "normal", status: w.manager ? "approved" : "requested", requestedById: w.personId, requestedAt: nowIso(), reviewedById: w.manager ? w.personId : undefined, version: 1 };
          db.groceries.set(g.id, g);
        }
        result = dup ? "Oats are already on your grocery list." : "Oats added to your grocery list.";
      } else if (sg.kind === "recognition" && staff) {
        const id = nextId("rec");
        db.recognition.set(id, { id, staffId: staff.id, householdId: w.householdId, kind: "milestone", message: "Thank you for keeping the floors spotless every day this month.", givenById: w.personId, createdAt: nowIso() });
        result = `Thank-you sent to ${staff.name.split(" ")[0]}.`;
      }
    }
    sg.state = decision === "accept" ? "accepted" : "dismissed";
    const { householdId: _h, state: _s, ...suggestion } = sg;
    void _h;
    void _s;
    const out = { suggestion, result };
    db.idempotency.set(key, out);
    return out;
  },
};

