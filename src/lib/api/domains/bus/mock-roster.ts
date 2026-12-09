// Bus mock, coordinator operations: shift release settings (BUS-13), roster templates, blackouts and generation
// (BUS-14), Bus Duty Assistant suggestions (Premium), the approval queue (BUS-15) and notices (BUS-16).
import "server-only";
import { conflict, notFound, problem, validation } from "../../errors";
import { delay } from "../../mock/core";
import { emit, store } from "../../mock/store";
import { hash } from "../../mock/demo-utils";
import { todayIn, weekdayOf, type StoredApproval, type StoredShift } from "../../mock/seeds/bus";
import { addDaysToLocalDate } from "@/lib/format/date";
import type { BusApi } from "./contract";
import type { Approval, ApprovalDetail, NoticeAudience, ReleaseSettings, RosterSuggestion, ShiftTemplate, Weekday } from "./types";
import {
  busDb,
  claimState,
  currentTerm,
  endMs,
  householdOfUser,
  nextId,
  nowIso,
  once,
  personName,
  requireCoordinator,
  requireTermManager,
  requiredShifts,
  rosterChange,
  shiftLabel,
  startMs,
  syncLegacy,
  termOf,
  toShift,
  who,
  type Who,
} from "./mock-shared";
import { volunteerPool } from "./mock-duty";
import { chargeAiUse } from "../ai/mock-shared";

const ver = (v: string | undefined) => Number(v ?? NaN);
const groupLabel: Record<string, string> = { all: "Everyone", tier_1: "Tier 1", tier_2: "Tier 2", early: "Early window", below_quota: "Below quota" };

function toRelease(termId: string): ReleaseSettings {
  const r = busDb().release.get(termId);
  if (!r) return { mode: "fcfs", windows: [], conflictRules: { blockOverlap: true, blockTwoBuses: true, blockBlackouts: true, minHoursBetween: 0 }, version: 0 };
  const now = Date.now();
  for (const w of r.windows) if (w.state !== "closed") w.state = Date.parse(w.opensAt) > now ? "upcoming" : Date.parse(w.closesAt) < now ? "closed" : "open";
  const { termId: _t, ...rest } = r; void _t;
  return structuredClone(rest);
}

function eligibleHouseholds(termId: string, group: string) {
  const db = busDb();
  const hhs = [...new Set(db.riders.filter((r) => r.termId === termId && r.active).map((r) => r.householdId))];
  const tiers: Record<string, string> = { hh_214: "tier_1", hh_118: "tier_2", hh_221: "tier_2", hh_156: "tier_1" };
  return hhs.filter((hh) => {
    if (group === "all") return true;
    if (group === "early") return [...db.exemptions.values()].some((x) => x.householdId === hh && x.type === "early_window" && x.status === "active");
    if (group === "below_quota") {
      const claimed = [...db.shifts.values()].filter((s) => s.termId === termId && s.assignments.some((a) => householdOfUser(a.userId) === hh)).length;
      return claimed < requiredShifts(hh, termId).required;
    }
    return (tiers[hh] ?? (hash(hh) % 2 ? "tier_1" : "tier_2")) === group;
  }).length;
}

function validateRelease(input: Omit<ReleaseSettings, "version">) {
  const errors: { field: string; code: string; message: string }[] = [];
  if ((input.mode === "staggered" || input.mode === "all_at_once") && !input.windows.length) errors.push({ field: "windows", code: "required", message: "Add at least one claiming window." });
  input.windows.forEach((w, i) => {
    if (Date.parse(w.closesAt) <= Date.parse(w.opensAt)) errors.push({ field: `windows.${i}.closesAt`, code: "range", message: "A window must close after it opens." });
    if (w.maxClaims !== undefined && (w.maxClaims < 1 || w.maxClaims > 20)) errors.push({ field: `windows.${i}.maxClaims`, code: "range", message: "Use 1 to 20 claims." });
  });
  if (input.conflictRules.minHoursBetween < 0 || input.conflictRules.minHoursBetween > 24) errors.push({ field: "conflictRules.minHoursBetween", code: "range", message: "Use 0 to 24 hours." });
  if (errors.length) throw validation(errors);
}

function schoolDays(campId: string, termId: string, from: string, to: string, weekdays: Weekday[], skipHolidays: boolean) {
  const db = busDb();
  const out: string[] = [];
  for (let d = from; d <= to; d = addDaysToLocalDate(d, 1)) {
    const wd = weekdayOf(d);
    if (!wd || !weekdays.includes(wd)) continue;
    if (skipHolidays && db.holidays.some((h) => h.campId === campId && h.date === d)) continue;
    if ([...db.blackouts.values()].some((b) => b.termId === termId && b.date === d)) continue;
    out.push(d);
  }
  return out;
}

// ---- Approvals ----------------------------------------------------------------------------------------------------

function toApproval(a: StoredApproval): Approval {
  return { id: a.id, type: a.type, requester: { id: a.requesterId ?? a.id, name: a.requesterName, houseNumber: a.houseNumber || undefined }, summary: a.summary, submittedAt: a.submittedAt, state: a.state, decidedBy: a.decidedBy, decidedAt: a.decidedAt, decisionNote: a.decisionNote, version: a.version };
}

function approvalBus(a: StoredApproval, campId: string): string | undefined {
  const db = busDb();
  if (a.swapId) return db.shifts.get(db.swaps.get(a.swapId)?.shiftId ?? "")?.busId;
  if (a.shiftId) return db.shifts.get(a.shiftId)?.busId;
  if (a.changeRequestId) {
    const c = db.changeRequests.get(a.changeRequestId);
    const r = db.riders.find((x) => x.id === c?.childId) ?? db.riders.find((x) => x.householdId === c?.householdId && x.active);
    if (r?.busId) return r.busId;
  }
  const m = /Bus (\d+)/.exec(a.summary);
  const named = m ? [...db.buses.values()].find((b) => b.campId === campId && b.name === `Bus ${m[1]}`) : undefined;
  const hhRider = db.riders.find((x) => x.houseNumber === a.houseNumber && x.campId === campId && x.active && x.busId);
  return named?.id ?? hhRider?.busId ?? [...db.buses.values()].find((b) => b.campId === campId && b.termId === currentTerm(campId)?.id)?.id;
}

function detail(a: StoredApproval, w: Who): ApprovalDetail {
  const db = busDb();
  const before: { label: string; value: string }[] = [];
  const after: { label: string; value: string }[] = [];
  const impact: string[] = [];
  let blocked: ApprovalDetail["blocked"];
  if (a.type === "swap" && a.swapId) {
    const sw = db.swaps.get(a.swapId);
    const sh = sw ? db.shifts.get(sw.shiftId) : undefined;
    if (sw && sh) {
      before.push({ label: "Shift", value: shiftLabel(sh) }, { label: "Volunteer", value: personName(sw.requesterId) });
      after.push({ label: "Shift", value: shiftLabel(sh) }, { label: "Volunteer", value: personName(sw.replacementId) });
      impact.push(`${personName(sw.requesterId)} stays assigned until you approve.`, "Approving creates a new roster version and posts it to the bus channel.");
      if (sw.state === "awaiting_replacement") blocked = { code: "swap_not_accepted", reason: `Waiting for ${personName(sw.replacementId)} to accept the swap.` };
      else if (sw.state !== "awaiting_coordinator") blocked = { code: "swap_closed", reason: "This swap was cancelled or declined." };
      else {
        const ok = claimState({ ...sh, assignments: sh.assignments.filter((x) => x.userId !== sw.requesterId) }, sw.replacementId, { dutyEligible: true, skip: ["window", "quota"], tz: w.tz });
        if (!ok.allowed) blocked = { code: "replacement_ineligible", reason: `${personName(sw.replacementId)} can't take this shift now: ${ok.reason}` };
      }
    }
  } else if (a.type === "release") {
    const sh = a.shiftId ? db.shifts.get(a.shiftId) : undefined;
    if (sh) {
      const left = sh.assignments.filter((x) => x.userId !== a.requesterId && personName(x.userId) !== a.requesterName);
      before.push({ label: "Shift", value: shiftLabel(sh) }, { label: "Volunteers", value: sh.assignments.map((x) => personName(x.userId)).join(", ") || "None" });
      after.push({ label: "Shift", value: shiftLabel(sh) }, { label: "Volunteers", value: left.map((x) => personName(x.userId)).join(", ") || "None" });
      impact.push(`The shift would have ${left.length} of ${sh.staffing} volunteers.`);
      if (Date.now() >= startMs(sh)) blocked = { code: "shift_started", reason: "This shift has already started." };
    } else blocked = { code: "shift_gone", reason: "The shift no longer exists." };
  } else if (a.changeRequestId) {
    const c = db.changeRequests.get(a.changeRequestId);
    const r = db.riders.find((x) => x.id === c?.childId);
    const stopName = (id?: string) => [...db.routes.values()].flatMap((x) => x.stops).find((s) => s.id === id)?.name ?? "Not set";
    if (c?.type === "stop" && r) {
      before.push({ label: "Morning stop", value: stopName(r.amStopId) });
      after.push({ label: "Morning stop", value: stopName((c.details as { amStopId?: string }).amStopId) });
    } else if (c) {
      before.push({ label: "Request", value: "Current enrollment" });
      after.push({ label: "Request", value: c.summary });
    }
    if (c) impact.push(`From ${c.effectiveDate}. Reason: ${c.reason}`);
  } else if (a.type === "late_enrollment" || a.type === "join") {
    before.push({ label: "Enrollment", value: "Not riding this term" });
    after.push({ label: "Enrollment", value: a.summary.replace(/^(Late enrollment|Join[^:]*): ?/, "") });
    impact.push("The family is told the outcome and the bus roster gets a new version.");
    if (a.overCapacity) blocked = { code: "capacity_reached", reason: "No seat on the requested run. Add a seat or move a rider in Routes, or deny with a reason." };
  } else if (a.type === "exception") {
    const hh = a.requesterId ? householdOfUser(a.requesterId) : undefined;
    const term = currentTerm(a.campId);
    const cur = hh && term ? requiredShifts(hh, term.id).required : undefined;
    before.push({ label: "Required shifts", value: cur !== undefined ? String(cur) : "Standard quota" });
    after.push({ label: "Required shifts", value: /reduce to (\d+)/.exec(a.summary)?.[1] ?? "Exempt" });
    impact.push("Creates an exemption with a reason code and expiry, recorded in the audit log.");
  } else {
    before.push({ label: "Roster", value: "Current" });
    after.push({ label: "Roster", value: a.summary });
  }
  if (a.type === "leave") impact.push("The household's riders come off the roster from the effective date.");
  const busId = approvalBus(a, a.campId);
  if (busId && !impact.some((x) => x.includes("roster version"))) impact.push(`Approving posts roster version ${(db.rosterVersionByBus.get(busId) ?? 1) + 1} to the ${db.buses.get(busId)?.name ?? "bus"} channel.`);
  return { ...toApproval(a), before, after, impact, blocked, documents: a.type === "exception" ? [{ id: "doc_1", name: "Supporting letter.pdf", url: "#document-preview" }] : [], history: [...a.history].sort((x, y) => y.at.localeCompare(x.at)) };
}

function applyApproval(a: StoredApproval, w: Who): string {
  const db = busDb();
  if (a.type === "swap" && a.swapId) {
    const sw = db.swaps.get(a.swapId)!;
    const sh = db.shifts.get(sw.shiftId)!;
    const asg = sh.assignments.find((x) => x.userId === sw.requesterId);
    if (asg) Object.assign(asg, { userId: sw.replacementId, claimedAt: nowIso(), checkedInAt: undefined, completedAt: undefined });
    else sh.assignments.push({ id: nextId("as"), userId: sw.replacementId, claimedAt: nowIso() });
    if (sw.exchangeShiftId) {
      const ex = db.shifts.get(sw.exchangeShiftId);
      const ea = ex?.assignments.find((x) => x.userId === sw.replacementId);
      if (ex && ea) ea.userId = sw.requesterId;
    }
    sw.state = "approved";
    sw.version += 1;
    sh.history.push({ id: nextId("sa"), actor: w.person.name, action: `Approved the swap: ${personName(sw.replacementId)} replaces ${personName(sw.requesterId)}`, at: nowIso() });
    sh.version += 1;
    syncLegacy(sh);
    return `Volunteer swap on ${shiftLabel(sh)}`;
  }
  if (a.type === "release" && a.shiftId) {
    const sh = db.shifts.get(a.shiftId)!;
    sh.assignments = sh.assignments.filter((x) => x.userId !== a.requesterId && personName(x.userId) !== a.requesterName);
    sh.history.push({ id: nextId("sa"), actor: w.person.name, action: `Approved the release for ${a.requesterName}`, at: nowIso() });
    sh.version += 1;
    syncLegacy(sh);
    return `Volunteer released from ${shiftLabel(sh)}`;
  }
  if (a.changeRequestId) {
    const c = db.changeRequests.get(a.changeRequestId);
    if (c) {
      c.status = "approved";
      const d = c.details as { am?: Weekday[]; pm?: Weekday[]; amStopId?: string; pmStopId?: string; busId?: string };
      const riders = db.riders.filter((r) => r.householdId === c.householdId && r.active && (!c.childId || r.id === c.childId));
      for (const r of riders) {
        if (c.type === "leave" || c.type === "remove_child") r.active = false;
        if (d.amStopId) r.amStopId = d.amStopId;
        if (d.pmStopId) r.pmStopId = d.pmStopId;
        if (d.am) r.am = [...d.am];
        if (d.pm) r.pm = [...d.pm];
        if (d.busId) r.busId = d.busId;
      }
      if (c.type === "leave") {
        const hh = store().households.find((h) => h.id === c.householdId);
        if (hh) hh.busStatus = "declined";
        db.enrollments.delete(c.householdId);
      }
      return c.summary;
    }
  }
  if (a.type === "exception" && a.requesterId) {
    const hh = householdOfUser(a.requesterId);
    const enr = hh ? db.enrollments.get(hh) : undefined;
    const term = currentTerm(a.campId);
    if (enr?.duty.choice === "exemption") enr.dutyStatus = "exemption_approved";
    else if (hh && term) {
      const amount = Number(/reduce to (\d+)/.exec(a.summary)?.[1] ?? 0);
      const id = nextId("ex");
      db.exemptions.set(id, { id, campId: a.campId, householdId: hh, houseNumber: a.houseNumber, type: "hardship", amount: Math.max(1, requiredShifts(hh, term.id).required - amount), reasonCodeId: "rc_hardship", grantedBy: w.person.name, grantedAt: nowIso(), expiresOn: term.endDate, status: "active", note: a.summary, version: 1 });
    }
    db.audit.push({ id: nextId("ba"), campId: a.campId, subject: "exemptions", actor: w.person.name, action: `Approved: ${a.summary} (House ${a.houseNumber})`, at: nowIso() });
    return `Duty exception approved for House ${a.houseNumber}`;
  }
  if (a.type === "late_enrollment" || a.type === "join") {
    for (const e of db.enrollments.values()) if (e.campId === a.campId && e.status === "late_pending" && store().households.find((h) => h.id === e.householdId)?.houseNumber === a.houseNumber) e.status = "enrolled";
    return `${a.type === "join" ? "New riders joined" : "Late enrollment added"}: House ${a.houseNumber}`;
  }
  return a.summary;
}

// ---- Suggestions (Premium) -------------------------------------------------------------------------------------

function suggestions(campId: string, termId: string, w: Who): RosterSuggestion[] {
  const db = busDb();
  const today = todayIn(campId);
  const horizon = addDaysToLocalDate(today, 14);
  const now = Date.now();
  const termShifts = [...db.shifts.values()].filter((s) => s.termId === termId);
  const load = new Map<string, number>();
  for (const s of termShifts) for (const a of s.assignments) load.set(a.userId, (load.get(a.userId) ?? 0) + 1);
  const pool = volunteerPool(campId).sort((a, b) => (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0));
  const out: RosterSuggestion[] = [];
  for (const s of termShifts.filter((x) => x.date >= today && x.date <= horizon && !x.blockedReason && !x.cancelled && x.assignments.length < x.staffing && startMs(x) > now).slice(0, 6)) {
    const pick = pool.find((p) => claimState(s, p.id, { dutyEligible: true, skip: ["window", "quota"], tz: w.tz }).allowed);
    if (pick) out.push({ id: `sg_fill_${s.id}_${pick.id}`, kind: "fill_gap", title: `Fill ${shiftLabel(s)}`, detail: `${pick.name} has ${load.get(pick.id) ?? 0} shifts this term, the fewest of the free volunteers.`, shiftId: s.id, userId: pick.id });
  }
  const busiest = [...load.entries()].sort((a, b) => b[1] - a[1])[0];
  const lightest = pool[0];
  if (busiest && lightest && busiest[1] - (load.get(lightest.id) ?? 0) >= 4)
    out.push({ id: `sg_rebalance_${busiest[0]}`, kind: "rebalance", title: "Rebalance the rotation", detail: `${personName(busiest[0])} holds ${busiest[1]} shifts and ${lightest.name} holds ${load.get(lightest.id) ?? 0}. Turn on fair rotation when you next generate.` });
  const hol = db.holidays.find((h) => h.campId === campId && h.date >= today && h.date <= horizon);
  if (hol && termShifts.some((s) => s.date === hol.date && s.assignments.length && !s.blockedReason))
    out.push({ id: `sg_holiday_${hol.date}`, kind: "holiday", title: `${hol.name} has shifts`, detail: `Shifts on ${hol.date} still have volunteers. Add a blackout so no bus runs and volunteers are told.` });
  return out.filter((x) => !db.dismissedSuggestions.has(x.id));
}

function matchesAudience(a: NoticeAudience, campId: string) {
  const db = busDb();
  const term = currentTerm(campId);
  const riders = db.riders.filter((r) => r.campId === campId && r.termId === term?.id && r.active).filter((r) => {
    if (!a.allBuses && a.busIds.length && !a.busIds.includes(r.busId ?? "")) return false;
    if (a.routeIds.length && !a.routeIds.includes(db.buses.get(r.busId ?? "")?.routeId ?? "")) return false;
    if (a.stopIds.length && !a.stopIds.includes(r.amStopId ?? "") && !a.stopIds.includes(r.pmStopId ?? "")) return false;
    if (a.schools.length && !a.schools.includes(r.schoolId)) return false;
    if (a.grades.length && !a.grades.includes(r.grade)) return false;
    const wds = a.date ? [weekdayOf(a.date)].filter(Boolean) : a.weekdays;
    const dirs = a.directions.length ? a.directions : (["am", "pm"] as const);
    if (wds.length && !wds.some((wd) => dirs.some((d) => (d === "am" ? r.am : r.pm).includes(wd!)))) return false;
    return true;
  });
  const busIds = new Set(riders.map((r) => r.busId).filter(Boolean) as string[]);
  const volunteers = new Set<string>();
  if (a.includeVolunteers || a.volunteersOnly)
    for (const s of db.shifts.values())
      if (s.campId === campId && busIds.has(s.busId) && (!a.date || s.date === a.date) && s.date >= todayIn(campId)) s.assignments.forEach((x) => volunteers.add(x.userId));
  return { households: a.volunteersOnly ? 0 : new Set(riders.map((r) => r.householdId)).size, volunteers: volunteers.size, busIds: [...busIds] };
}

export const busRosterMock: Pick<
  BusApi,
  | "releaseSettings"
  | "saveReleaseSettings"
  | "previewRelease"
  | "closeReleaseWindow"
  | "shiftTemplates"
  | "saveShiftTemplate"
  | "deleteShiftTemplate"
  | "blackouts"
  | "addBlackout"
  | "removeBlackout"
  | "previewRoster"
  | "generateRoster"
  | "rosterVersions"
  | "rosterShifts"
  | "rosterSuggestions"
  | "decideSuggestion"
  | "approvals"
  | "approval"
  | "decideApproval"
  | "noticeOptions"
  | "audiencePreview"
  | "busNotices"
  | "sendNotice"
  | "statusTemplates"
  | "saveStatusTemplate"
  | "deleteStatusTemplate"
> = {
  async releaseSettings(session, campId, termId) {
    await delay();
    requireCoordinator(who(session, campId));
    termOf(campId, termId);
    return toRelease(termId);
  },

  async saveReleaseSettings(session, campId, termId, input, ifMatch) {
    await delay();
    const w = who(session, campId);
    requireTermManager(w);
    termOf(campId, termId);
    const db = busDb();
    const cur = db.release.get(termId);
    if (cur && ver(ifMatch) !== cur.version) throw conflict("stale", "Someone else saved these settings. Reload to see their changes.", toRelease(termId));
    validateRelease(input);
    db.release.set(termId, { termId, ...structuredClone(input), windows: input.windows.map((x) => ({ ...x, id: x.id || nextId("win") })), version: (cur?.version ?? 0) + 1 });
    db.audit.push({ id: nextId("ba"), campId, subject: "rules", actor: w.person.name, action: `Saved shift release settings (${input.mode.replace("_", " ")})`, at: nowIso() });
    emit(campId, { topic: "bus:duty", type: "bus.release.changed", occurredAt: nowIso(), data: {} });
    return toRelease(termId);
  },

  async previewRelease(session, campId, termId, input) {
    await delay();
    requireCoordinator(who(session, campId));
    termOf(campId, termId);
    validateRelease(input);
    return { windows: input.windows.map((x) => ({ opensAt: x.opensAt, closesAt: x.closesAt, group: groupLabel[x.group] ?? x.group, eligibleHouseholds: eligibleHouseholds(termId, x.group) })) };
  },

  async closeReleaseWindow(session, campId, termId, windowId) {
    await delay();
    requireTermManager(who(session, campId));
    termOf(campId, termId);
    const r = busDb().release.get(termId);
    const win = r?.windows.find((x) => x.id === windowId);
    if (!r || !win) throw notFound();
    if (win.state === "closed") throw conflict("window_closed", "This window is already closed.");
    win.state = "closed";
    win.closesAt = nowIso();
    r.version += 1;
    emit(campId, { topic: "bus:duty", type: "bus.release.changed", occurredAt: nowIso(), data: {} });
    return toRelease(termId);
  },

  async shiftTemplates(session, campId, termId) {
    await delay();
    requireCoordinator(who(session, campId));
    termOf(campId, termId);
    return { items: [...busDb().templates.values()].filter((t) => t.termId === termId).map(({ termId: _t, ...t }) => (void _t, t)) };
  },

  async saveShiftTemplate(session, campId, termId, input, templateId) {
    await delay();
    const w = who(session, campId);
    requireCoordinator(w);
    termOf(campId, termId);
    const errors: { field: string; code: string; message: string }[] = [];
    if (!input.name.trim()) errors.push({ field: "name", code: "required", message: "Name the shift." });
    if (input.end <= input.start) errors.push({ field: "end", code: "range", message: "The shift must end after it starts." });
    if (input.staffing < 1 || input.staffing > 6) errors.push({ field: "staffing", code: "range", message: "Use 1 to 6 volunteers." });
    if (errors.length) throw validation(errors);
    const db = busDb();
    if (templateId) {
      const t = db.templates.get(templateId);
      if (!t || t.termId !== termId) throw notFound();
      Object.assign(t, structuredClone(input), { name: input.name.trim(), version: t.version + 1 });
      const { termId: _t, ...rest } = t; void _t;
      return rest;
    }
    const id = nextId("st");
    const t = { ...structuredClone(input), name: input.name.trim(), id, termId, version: 1 };
    db.templates.set(id, t);
    const { termId: _t, ...rest } = t; void _t;
    return rest as ShiftTemplate;
  },

  async deleteShiftTemplate(session, campId, termId, templateId) {
    await delay();
    requireCoordinator(who(session, campId));
    const db = busDb();
    const t = db.templates.get(templateId);
    if (!t || t.termId !== termId) throw notFound();
    const used = [...db.shifts.values()].some((s) => s.termId === termId && s.templateName === t.name && s.date >= todayIn(campId) && s.assignments.length);
    if (used) throw conflict("template_in_use", "Upcoming shifts from this template have volunteers. Remove them or let the term finish first.");
    db.templates.delete(templateId);
  },

  async blackouts(session, campId, termId) {
    await delay();
    requireCoordinator(who(session, campId));
    termOf(campId, termId);
    const db = busDb();
    return {
      items: [...db.blackouts.values()]
        .filter((b) => b.termId === termId)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((b) => ({ id: b.id, date: b.date, reason: b.reason, claimedShifts: [...db.shifts.values()].filter((s) => s.termId === termId && s.date === b.date && s.history.some((h) => h.action.startsWith("Blackout removed"))).length })),
      holidays: db.holidays.filter((h) => h.campId === campId).map((h) => ({ date: h.date, name: h.name })),
    };
  },

  async addBlackout(session, campId, termId, input) {
    await delay();
    const w = who(session, campId);
    requireCoordinator(w);
    const term = termOf(campId, termId);
    const db = busDb();
    const errors: { field: string; code: string; message: string }[] = [];
    if (!input.date || input.date < term.startDate || input.date > term.endDate) errors.push({ field: "date", code: "range", message: "Pick a date inside the term." });
    if (!input.reason.trim()) errors.push({ field: "reason", code: "required", message: "Give a reason." });
    if (errors.length) throw validation(errors);
    if ([...db.blackouts.values()].some((b) => b.termId === termId && b.date === input.date)) throw conflict("blackout_exists", "That date is already blacked out.");
    const affected = [...db.shifts.values()].filter((s) => s.termId === termId && s.date === input.date && s.assignments.length);
    const people = new Set(affected.flatMap((s) => s.assignments.map((a) => a.userId)));
    if (affected.length && !input.confirm) throw conflict("shifts_claimed", `${affected.length} ${affected.length === 1 ? "shift has" : "shifts have"} volunteers on this date (${people.size} ${people.size === 1 ? "person" : "people"}). They'll be released and told.`, { shifts: affected.length, volunteers: people.size });
    const id = nextId("bo");
    db.blackouts.set(id, { id, termId, date: input.date, reason: input.reason.trim() });
    for (const s of [...db.shifts.values()].filter((x) => x.termId === termId && x.date === input.date)) {
      s.blockedReason = input.reason.trim();
      if (s.assignments.length) s.history.push({ id: nextId("sa"), actor: w.person.name, action: `Blackout removed ${s.assignments.map((a) => personName(a.userId)).join(", ")}`, at: nowIso(), reason: input.reason.trim() });
      for (const a of s.assignments) emit(campId, { topic: `user:${a.userId}`, type: "bus.shift.blackout", occurredAt: nowIso(), data: { shiftId: s.id } });
      s.assignments = [];
      s.version += 1;
      syncLegacy(s);
    }
    db.stamp += 1;
    emit(campId, { topic: "bus:duty", type: "bus.blackout", occurredAt: nowIso(), data: {} });
    return { id, date: input.date, reason: input.reason.trim(), claimedShifts: affected.length };
  },

  async removeBlackout(session, campId, termId, blackoutId) {
    await delay();
    requireCoordinator(who(session, campId));
    const db = busDb();
    const b = db.blackouts.get(blackoutId);
    if (!b || b.termId !== termId) throw notFound();
    db.blackouts.delete(blackoutId);
    for (const s of db.shifts.values())
      if (s.termId === termId && s.date === b.date) {
        delete s.blockedReason;
        s.version += 1;
      }
    db.stamp += 1;
  },

  async previewRoster(session, campId, termId, input) {
    await delay();
    requireCoordinator(who(session, campId));
    const term = termOf(campId, termId);
    const db = busDb();
    const errors: { field: string; code: string; message: string }[] = [];
    if (!input.templateIds.length) errors.push({ field: "templateIds", code: "required", message: "Pick at least one shift template." });
    if (!input.weekdays.length) errors.push({ field: "weekdays", code: "required", message: "Pick at least one weekday." });
    if (input.range.to < input.range.from) errors.push({ field: "range.to", code: "range", message: "The end date must be after the start." });
    if (input.range.from < term.startDate || input.range.to > term.endDate) errors.push({ field: "range.from", code: "range", message: "Keep the range inside the term." });
    if (errors.length) throw validation(errors);
    const days = schoolDays(campId, termId, input.range.from, input.range.to, input.weekdays, input.skipHolidays);
    const buses = [...db.buses.values()].filter((b) => b.termId === termId);
    const templates = input.templateIds.map((id) => db.templates.get(id)).filter((t): t is NonNullable<typeof t> => Boolean(t));
    let shifts = 0;
    let slots = 0;
    let existing = 0;
    for (const d of days)
      for (const b of buses)
        for (const t of templates) {
          if (t.direction === "other") continue;
          const staffing = input.staffingOverrides.find((o) => o.busId === b.id)?.staffing ?? t.staffing;
          if (db.shifts.has(`sh_${b.id}_${d}_${t.direction}`)) existing += 1;
          else {
            shifts += 1;
            slots += staffing;
          }
        }
    const pool = volunteerPool(campId);
    const per = pool.length ? slots / pool.length : 0;
    const gaps = pool.length * Math.max(1, days.length / 5) * 2 < slots ? [{ label: `${Math.ceil(slots - pool.length * Math.max(1, days.length / 5) * 2)} slots may stay open: fewer volunteers than places` }] : [];
    const previewId = nextId("rp");
    db.previews.set(previewId, { termId, stamp: db.stamp, input: structuredClone(input) });
    return {
      previewId,
      shifts,
      slots,
      gaps,
      fairness: { min: Math.floor(per * (input.fairRotation ? 0.9 : 0.5)), median: Math.round(per), max: Math.ceil(per * (input.fairRotation ? 1.1 : 1.8)), mostRepeated: pool[0] ? `${pool[hash(previewId) % pool.length]!.name} on ${input.weekdays[0]?.toUpperCase() ?? "MON"} mornings` : "None" },
      conflicts: existing ? [{ label: `${existing} shifts already exist in this range and keep their volunteers`, href: "?view=shifts" }] : [],
      manifestsChanged: 0,
    };
  },

  async generateRoster(session, campId, termId, previewId, key) {
    await delay();
    const w = who(session, campId);
    requireCoordinator(w);
    termOf(campId, termId);
    return once(key, () => {
      const db = busDb();
      const p = db.previews.get(previewId);
      if (!p || p.termId !== termId) throw notFound();
      if (p.stamp !== db.stamp) throw conflict("preview_stale", "Shifts or enrollments changed since the preview. Preview again before generating.");
      const days = schoolDays(campId, termId, p.input.range.from, p.input.range.to, p.input.weekdays, p.input.skipHolidays);
      const pool = volunteerPool(campId);
      const load = new Map<string, number>();
      for (const s of db.shifts.values()) if (s.termId === termId) for (const a of s.assignments) load.set(a.userId, (load.get(a.userId) ?? 0) + 1);
      let created = 0;
      for (const d of days)
        for (const b of [...db.buses.values()].filter((x) => x.termId === termId))
          for (const tid of p.input.templateIds) {
            const t = db.templates.get(tid);
            if (!t || t.direction === "other") continue;
            const id = `sh_${b.id}_${d}_${t.direction}`;
            if (db.shifts.has(id)) continue;
            const staffing = p.input.staffingOverrides.find((o) => o.busId === b.id)?.staffing ?? t.staffing;
            const s: StoredShift = { id, campId, termId, busId: b.id, date: d, direction: t.direction, templateName: t.name, start: t.start, end: t.end, staffing, assignments: [], credit: { status: "none" }, issues: [], history: [], version: 1 };
            if (p.input.fairRotation) {
              const order = [...pool].sort((x, y) => (load.get(x.id) ?? 0) - (load.get(y.id) ?? 0) || x.name.localeCompare(y.name));
              for (const v of order) {
                if (s.assignments.length >= staffing) break;
                if (!claimState(s, v.id, { dutyEligible: true, skip: ["window", "quota"], tz: w.tz }).allowed) continue;
                s.assignments.push({ id: nextId("as"), userId: v.id, claimedAt: nowIso() });
                load.set(v.id, (load.get(v.id) ?? 0) + 1);
              }
            }
            s.history.push({ id: nextId("sa"), actor: w.person.name, action: s.assignments.length ? `Generated with ${s.assignments.map((a) => personName(a.userId)).join(", ")}` : "Generated (open for claims)", at: nowIso() });
            db.shifts.set(id, s);
            created += 1;
          }
      const version = Math.max(0, ...db.rosterVersions.filter((v) => v.termId === termId).map((v) => v.version)) + 1;
      const entry = { termId, version, at: nowIso(), actor: w.person.name, summary: `${created} shifts generated ${p.input.range.from} to ${p.input.range.to}${p.input.fairRotation ? " with fair rotation" : ""}` };
      db.rosterVersions.push(entry);
      db.previews.delete(previewId);
      db.stamp += 1;
      emit(campId, { topic: "bus:duty", type: "bus.roster.generated", occurredAt: nowIso(), data: { version } });
      return { version, at: entry.at, actor: entry.actor, summary: entry.summary };
    });
  },

  async rosterVersions(session, campId, termId) {
    await delay();
    requireCoordinator(who(session, campId));
    termOf(campId, termId);
    return { items: busDb().rosterVersions.filter((v) => v.termId === termId).sort((a, b) => b.version - a.version).map(({ termId: _t, ...v }) => (void _t, v)) };
  },

  async rosterShifts(session, campId, q) {
    await delay();
    const w = who(session, campId);
    requireCoordinator(w);
    termOf(campId, q.termId);
    const today = todayIn(campId);
    const now = Date.now();
    const all = [...busDb().shifts.values()]
      .filter((s) => s.termId === q.termId && (q.date ? s.date === q.date : s.date >= today && endMs(s) > now - 86_400_000) && (!q.busId || s.busId === q.busId) && (q.staffing !== "under" || (s.assignments.length < s.staffing && !s.blockedReason)))
      .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.busId.localeCompare(b.busId));
    const page = Math.max(1, q.page ?? 1);
    return { items: all.slice((page - 1) * 20, page * 20).map((s) => toShift(s, w)), total: all.length, volunteers: volunteerPool(campId) };
  },

  async rosterSuggestions(session, campId, termId) {
    await delay();
    const w = who(session, campId);
    requireCoordinator(w);
    termOf(campId, termId);
    if (!w.features.includes("ai")) throw problem(423, "plan_locked", "Premium feature", "The Bus Duty Assistant is part of the Premium plan.", { feature: "ai" } as never);
    return { items: suggestions(campId, termId, w) };
  },

  async decideSuggestion(session, campId, termId, suggestionId, decision) {
    await delay();
    const w = who(session, campId);
    requireCoordinator(w);
    termOf(campId, termId);
    if (!w.features.includes("ai")) throw problem(423, "plan_locked", "Premium feature", "The Bus Duty Assistant is part of the Premium plan.", { feature: "ai" } as never);
    if (decision === "accept") chargeAiUse(campId); // shared Connect AI allowance (batch 9)
    const db = busDb();
    const s = suggestions(campId, termId, w).find((x) => x.id === suggestionId);
    if (!s) throw conflict("suggestion_gone", "This suggestion no longer applies. The list has been refreshed.");
    if (decision === "accept" && s.kind === "fill_gap" && s.shiftId && s.userId) {
      const sh = db.shifts.get(s.shiftId)!;
      const ok = claimState(sh, s.userId, { dutyEligible: true, skip: ["window", "quota"], tz: w.tz });
      if (!ok.allowed) throw conflict(ok.code!, ok.reason!);
      sh.assignments.push({ id: nextId("as"), userId: s.userId, claimedAt: nowIso() });
      sh.history.push({ id: nextId("sa"), actor: w.person.name, action: `Assigned ${personName(s.userId)} (Bus Duty Assistant suggestion)`, at: nowIso() });
      sh.version += 1;
      syncLegacy(sh);
      db.stamp += 1;
      db.audit.push({ id: nextId("ba"), campId, subject: "assignments", actor: w.person.name, action: `Accepted an Assistant suggestion: ${personName(s.userId)} to ${shiftLabel(sh)}`, at: nowIso() });
    }
    db.dismissedSuggestions.add(suggestionId);
    return { items: suggestions(campId, termId, w) };
  },

  async approvals(session, campId, q) {
    await delay();
    requireCoordinator(who(session, campId));
    const all = [...busDb().approvals.values()]
      .filter((a) => a.campId === campId && (q.status === "pending" ? a.state === "pending" || a.state === "awaiting_replacement" : a.state === "approved" || a.state === "denied") && (!q.type || a.type === q.type))
      .sort((a, b) => (q.status === "pending" ? a.submittedAt.localeCompare(b.submittedAt) : (b.decidedAt ?? "").localeCompare(a.decidedAt ?? "")));
    const page = Math.max(1, q.page ?? 1);
    return { items: all.slice((page - 1) * 10, page * 10).map(toApproval), total: all.length };
  },

  async approval(session, campId, approvalId) {
    await delay();
    const w = who(session, campId);
    requireCoordinator(w);
    const a = busDb().approvals.get(approvalId);
    if (!a || a.campId !== campId) throw notFound();
    return detail(a, w);
  },

  async decideApproval(session, campId, approvalId, input, ifMatch, key) {
    await delay();
    const w = who(session, campId);
    requireCoordinator(w);
    return once(key, () => {
      const db = busDb();
      const a = db.approvals.get(approvalId);
      if (!a || a.campId !== campId) throw notFound();
      if (a.state === "approved" || a.state === "denied") throw conflict("already_decided", `${a.decidedBy ?? "Another coordinator"} already decided this request.`, toApproval(a));
      if (ver(ifMatch) !== a.version) throw conflict("stale", "This request changed a moment ago. Review it again.", toApproval(a));
      if (input.decision === "deny" && !input.reasonCode && !input.note?.trim()) throw validation([{ field: "note", code: "required", message: "Give a reason so the family knows why." }]);
      if (input.decision === "approve") {
        const d = detail(a, w);
        if (d.blocked) throw conflict(d.blocked.code, d.blocked.reason);
      }
      const reasonName = input.reasonCode ? db.reasonCodes.get(input.reasonCode)?.name : undefined;
      const note = [reasonName, input.note?.trim()].filter(Boolean).join(": ") || undefined;
      if (input.decision === "approve") {
        const summary = applyApproval(a, w);
        const busId = approvalBus(a, campId);
        if (busId) rosterChange(busId, summary);
      } else {
        if (a.swapId) {
          const sw = db.swaps.get(a.swapId);
          if (sw) {
            sw.state = "denied";
            sw.version += 1;
            db.shifts.get(sw.shiftId)?.history.push({ id: nextId("sa"), actor: w.person.name, action: "Denied the swap", at: nowIso(), reason: note });
          }
        }
        if (a.changeRequestId) {
          const c = db.changeRequests.get(a.changeRequestId);
          if (c) Object.assign(c, { status: "denied", decisionReason: note });
        }
      }
      a.state = input.decision === "approve" ? "approved" : "denied";
      a.decidedBy = w.person.name;
      a.decidedAt = nowIso();
      a.decisionNote = note;
      a.version += 1;
      a.history.push({ id: nextId("ah"), actor: w.person.name, action: input.decision === "approve" ? "Approved" : `Denied${note ? `: ${note}` : ""}`, at: nowIso() });
      db.audit.push({ id: nextId("ba"), campId, subject: "assignments", actor: w.person.name, action: `${input.decision === "approve" ? "Approved" : "Denied"}: ${a.summary}`, reason: note, at: nowIso() });
      db.stamp += 1;
      if (a.requesterId) emit(campId, { topic: `user:${a.requesterId}`, type: "bus.approval.decided", occurredAt: nowIso(), data: { approvalId, decision: input.decision } });
      emit(campId, { topic: "bus:approvals", type: "bus.approvals.changed", occurredAt: nowIso(), data: {} });
      return toApproval(a);
    });
  },

  async noticeOptions(session, campId) {
    await delay();
    requireCoordinator(who(session, campId));
    const db = busDb();
    const term = currentTerm(campId);
    const buses = [...db.buses.values()].filter((b) => b.termId === term?.id);
    const routes = [...db.routes.values()].filter((r) => r.campId === campId && !r.deleted);
    return {
      buses: buses.map((b) => ({ id: b.id, name: b.name })),
      routes: routes.map((r) => ({ id: r.id, name: r.name })),
      stops: routes.flatMap((r) => r.stops.map((s) => ({ id: s.id, name: `${s.name} (${r.name})` }))),
      schools: db.schools.filter((s) => s.campId === campId).map((s) => s.id),
      grades: term?.grades ?? [],
    };
  },

  async audiencePreview(session, campId, audience) {
    await delay();
    requireCoordinator(who(session, campId));
    const { households, volunteers } = matchesAudience(audience, campId);
    return { households, volunteers };
  },

  async busNotices(session, campId, page) {
    await delay();
    requireCoordinator(who(session, campId));
    const all = busDb().notices.filter((n) => n.campId === campId).sort((a, b) => b.sentAt.localeCompare(a.sentAt));
    const p = Math.max(1, page ?? 1);
    return { items: all.slice((p - 1) * 10, p * 10).map(({ campId: _c, ...n }) => (void _c, n)), total: all.length };
  },

  async sendNotice(session, campId, input, key) {
    await delay();
    const w = who(session, campId);
    requireCoordinator(w);
    return once(key, () => {
      const errors: { field: string; code: string; message: string }[] = [];
      if (!input.title.trim()) errors.push({ field: "title", code: "required", message: "Add a title." });
      if (input.title.length > 80) errors.push({ field: "title", code: "too_long", message: "Keep the title under 80 characters." });
      if (!input.body.trim()) errors.push({ field: "body", code: "required", message: "Write the notice." });
      if (errors.length) throw validation(errors);
      const db = busDb();
      const m = matchesAudience(input.audience, campId);
      if (!m.households && !m.volunteers) throw conflict("no_recipients", "No one matches this audience. Widen the filters.");
      const a = input.audience;
      const parts = [
        a.allBuses || !a.busIds.length ? "All buses" : a.busIds.map((id) => db.buses.get(id)?.name).join(", "),
        a.directions.length === 1 ? a.directions[0]!.toUpperCase() : undefined,
        a.date ? a.date : undefined,
        a.grades.length ? a.grades.join(", ") : undefined,
        a.volunteersOnly ? "volunteers" : a.includeVolunteers ? "households and volunteers" : "households",
      ].filter(Boolean);
      const total = m.households + m.volunteers;
      const n = { id: nextId("bn"), campId, title: input.title.trim(), audienceSummary: parts.join(" · "), sentAt: nowIso(), sender: w.person.name, urgency: input.urgency, delivered: { households: m.households, volunteers: m.volunteers, push: input.push ? Math.round(total * 0.85) : 0, email: input.email ? total : 0 } };
      db.notices.push(n);
      if (input.postToChannels)
        for (const busId of m.busIds) {
          db.posts.push({ id: nextId("cp"), campId, busId, kind: "announcement", body: `${input.title.trim()}\n\n${input.body.trim()}`, urgent: input.urgency === "urgent", authorId: w.person.id, attachments: [], createdAt: nowIso() });
          emit(campId, { topic: `bus:${busId}:channel`, type: "bus.channel.post", occurredAt: nowIso(), data: { busId } });
        }
      const { campId: _c, ...rest } = n; void _c;
      return rest;
    });
  },

  async statusTemplates(session, campId) {
    await delay();
    requireCoordinator(who(session, campId));
    return { items: [...busDb().statusTemplates.values()].filter((t) => t.campId === campId).map(({ campId: _c, ...t }) => (void _c, t)) };
  },

  async saveStatusTemplate(session, campId, input, templateId) {
    await delay();
    requireCoordinator(who(session, campId));
    if (!input.message.trim()) throw validation([{ field: "message", code: "required", message: "Write the template." }]);
    if (input.message.length > 200) throw validation([{ field: "message", code: "too_long", message: "Keep it under 200 characters." }]);
    const db = busDb();
    if (templateId) {
      const t = db.statusTemplates.get(templateId);
      if (!t || t.campId !== campId) throw notFound();
      Object.assign(t, { type: input.type, message: input.message.trim() });
      const { campId: _c, ...rest } = t; void _c;
      return rest;
    }
    const id = nextId("tpl");
    db.statusTemplates.set(id, { id, campId, type: input.type, message: input.message.trim() });
    return { id, type: input.type, message: input.message.trim() };
  },

  async deleteStatusTemplate(session, campId, templateId) {
    await delay();
    requireCoordinator(who(session, campId));
    const db = busDb();
    const t = db.statusTemplates.get(templateId);
    if (!t || t.campId !== campId) throw notFound();
    db.statusTemplates.delete(templateId);
  },
};
