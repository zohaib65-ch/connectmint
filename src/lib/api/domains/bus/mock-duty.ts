// Bus mock, duty side: shift lists, claim / release / swap (business rules 22–26), shift run (check in, complete,
// issues), credit verification and coordinator assignment.
import "server-only";
import { conflict, forbidden, notFound, validation } from "../../errors";
import { delay } from "../../mock/core";
import { emit, store } from "../../mock/store";
import type { StoredShift } from "../../mock/seeds/bus";
import type { BusApi } from "./contract";
import type { ShiftDetail, Swap } from "./types";
import {
  MIN,
  busDb,
  claimState,
  currentTerm,
  endMs,
  houseNumberOf,
  householdOfUser,
  nextId,
  nowIso,
  once,
  personName,
  releaseState,
  requireCoordinator,
  requireProgramme,
  requiredShifts,
  shiftLabel,
  shiftOf,
  startMs,
  swapState,
  syncLegacy,
  toShift,
  who,
  windowFor,
  type Who,
} from "./mock-shared";

/** Duty-eligible volunteers in the camp: opted-in adults, bus volunteers and the seed volunteer pool. */
export function volunteerPool(campId: string): { id: string; name: string; houseNumber?: string }[] {
  const db = busDb();
  const ids = new Set<string>();
  for (const p of store().people) if (p.memberships.some((m) => m.campId === campId && m.roles.includes("bus_volunteer"))) ids.add(p.id);
  for (const e of db.enrollments.values()) if (e.campId === campId && e.duty.choice === "opt_in") e.duty.volunteerIds.forEach((id) => ids.add(id));
  for (const v of db.extraVolunteers) if (v.campId === campId) ids.add(v.id);
  return [...ids].map((id) => ({ id, name: personName(id), houseNumber: houseNumberOf(id) })).sort((a, b) => a.name.localeCompare(b.name));
}

const audit = (s: StoredShift, actor: string, action: string, reason?: string) => s.history.push({ id: nextId("sa"), actor, action, at: nowIso(), reason });
const bump = (s: StoredShift) => {
  s.version += 1;
  busDb().stamp += 1;
  syncLegacy(s);
  emit(s.campId, { topic: "bus:duty", type: "bus.shift.changed", occurredAt: nowIso(), data: { shiftId: s.id } });
};

function ownShift(w: Who, s: StoredShift) {
  const a = s.assignments.find((x) => x.userId === w.person.id);
  if (!a) throw forbidden("You're not assigned to this shift.");
  return a;
}

function toSwap(id: string, userId: string): Swap {
  const db = busDb();
  const s = db.swaps.get(id)!;
  const sh = db.shifts.get(s.shiftId)!;
  return {
    id: s.id,
    shiftId: s.shiftId,
    shiftLabel: shiftLabel(sh),
    requester: { id: s.requesterId, name: personName(s.requesterId) },
    replacement: { id: s.replacementId, name: personName(s.replacementId) },
    exchangeShiftLabel: s.exchangeShiftId ? shiftLabel(db.shifts.get(s.exchangeShiftId)!) : undefined,
    note: s.note,
    state: s.state,
    createdAt: s.createdAt,
    direction: s.replacementId === userId ? "incoming" : "outgoing",
    version: s.version,
  };
}

function manifestSummary(s: StoredShift): ShiftDetail["manifest"] {
  if (s.direction === "other") return null;
  const db = busDb();
  const m = db.manifests.get(db.manifestKey(s.busId, s.date, s.direction));
  const boardedNotDropped = m ? [...m.states.values()].filter((x) => x.status === "boarded").length : 0;
  return { busId: s.busId, date: s.date, direction: s.direction, closed: Boolean(m?.closedAt), boardedNotDropped };
}

export function shiftDetail(s: StoredShift, w: Who): ShiftDetail {
  const db = busDb();
  const base = toShift(s, w);
  const mine = s.assignments.find((a) => a.userId === w.person.id);
  const swap = [...db.swaps.values()].find((x) => x.shiftId === s.id && (x.state === "awaiting_replacement" || x.state === "awaiting_coordinator"));
  const now = Date.now();
  const manifest = manifestSummary(s);
  const runState: ShiftDetail["runState"] = !mine
    ? "open"
    : swap && swap.requesterId === w.person.id
      ? "swap_pending"
      : mine.missed
        ? "missed"
        : mine.completedAt
          ? "completed"
          : mine.checkedInAt
            ? "checked_in"
            : "assigned";
  const canCheckIn = !mine
    ? { allowed: false, code: "not_assigned", reason: "Only volunteers on this shift can check in." }
    : mine.checkedInAt
      ? { allowed: false, code: "already_checked_in", reason: "You've checked in." }
      : s.cancelled
        ? { allowed: false, code: "cancelled", reason: "This run was cancelled." }
        : now < startMs(s) - 30 * MIN
          ? { allowed: false, code: "too_early", reason: "Check-in opens 30 minutes before the shift starts." }
          : now > endMs(s) + 60 * MIN
            ? { allowed: false, code: "too_late", reason: "Check-in has closed for this shift. Contact your coordinator." }
            : { allowed: true };
  const canComplete = !mine?.checkedInAt
    ? { allowed: false, code: "not_checked_in", reason: "Check in before completing the shift." }
    : mine.completedAt
      ? { allowed: false, code: "already_completed", reason: "You've completed this shift." }
      : manifest && manifest.boardedNotDropped > 0
        ? { allowed: false, code: "riders_on_board", reason: `${manifest.boardedNotDropped} ${manifest.boardedNotDropped === 1 ? "rider is" : "riders are"} still marked Boarded. Mark them Dropped off on the manifest first.` }
        : { allowed: true };
  const route = db.routes.get(db.buses.get(s.busId)!.routeId);
  const first = route?.stops[0];
  return {
    ...base,
    runState,
    checkIns: s.assignments.filter((a) => a.checkedInAt).map((a) => ({ userId: a.userId, name: personName(a.userId), at: a.checkedInAt! })),
    completedAt: s.assignments.map((a) => a.completedAt).filter(Boolean).sort().at(-1),
    credit: s.credit,
    issues: [...s.issues].sort((a, b) => b.at.localeCompare(a.at)),
    history: [...s.history].sort((a, b) => b.at.localeCompare(a.at)),
    manifest,
    firstStop: first ? `${first.name}, ${s.direction === "pm" ? (first.pmTime ?? first.amTime) : (first.amTime ?? first.pmTime)}` : undefined,
    swapWith: swap ? personName(swap.replacementId) : undefined,
    canCheckIn,
    canComplete,
    canVerify: w.coordinator && s.credit.status === "pending",
    canReassign: w.coordinator && Date.now() < startMs(s),
    isAssigned: Boolean(mine),
  };
}

/** The shift as a replacement would see it once the requester has left. */
const without = (s: StoredShift, userId: string): StoredShift => ({ ...s, assignments: s.assignments.filter((a) => a.userId !== userId) });

export const busDutyMock: Pick<
  BusApi,
  | "duty"
  | "dutySummary"
  | "shift"
  | "claimShift"
  | "releaseShift"
  | "swapCandidates"
  | "requestSwap"
  | "swaps"
  | "respondSwap"
  | "checkIn"
  | "completeShift"
  | "reportIssue"
  | "decideCredit"
  | "assignVolunteer"
  | "removeAssignment"
> = {
  async duty(session, campId, q) {
    await delay();
    const w = who(session, campId);
    requireProgramme(w);
    const term = currentTerm(campId);
    const items = [...busDb().shifts.values()]
      .filter((s) => s.campId === campId && s.termId === term?.id && s.date >= q.from && s.date <= q.to)
      .filter((s) => (!q.busId || s.busId === q.busId) && (!q.direction || s.direction === q.direction))
      .filter((s) => (!q.mine || s.assignments.some((a) => a.userId === w.person.id)) && (!q.open || (s.assignments.length < s.staffing && !s.blockedReason && !s.cancelled)))
      .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.busId.localeCompare(b.busId))
      .map((s) => toShift(s, w));
    return { items };
  },

  async dutySummary(session, campId) {
    await delay();
    const w = who(session, campId);
    requireProgramme(w);
    const db = busDb();
    const term = currentTerm(campId)!;
    const hh = w.household?.id ?? householdOfUser(w.person.id);
    const req = hh ? requiredShifts(hh, term.id) : { required: 0, exempt: false, adjustments: [] };
    const termShifts = [...db.shifts.values()].filter((s) => s.termId === term.id);
    const householdAssignments = termShifts.flatMap((s) => s.assignments.filter((a) => householdOfUser(a.userId) === hh).map((a) => ({ s, a })));
    const win = windowFor(hh, term.id, w.tz);
    const now = Date.now();
    const next = termShifts.filter((s) => !s.cancelled && s.assignments.some((a) => a.userId === w.person.id) && endMs(s) > now).sort((a, b) => startMs(a) - startMs(b))[0];
    return {
      required: req.required,
      claimed: householdAssignments.filter((x) => !x.a.missed).length,
      completed: householdAssignments.filter((x) => x.a.completedAt).length,
      credits: { verified: householdAssignments.filter((x) => x.a.completedAt && x.s.credit.status === "verified").length, pending: householdAssignments.filter((x) => x.a.completedAt && x.s.credit.status === "pending").length },
      adjustments: req.adjustments,
      release: { mode: win.mode, state: win.state, opensAt: "window" in win ? win.window?.opensAt : undefined, closesAt: "window" in win ? win.window?.closesAt : undefined, tier: "tier" in win ? win.tier : undefined },
      nextShift: next ? toShift(next, w) : undefined,
      incomingSwaps: [...db.swaps.values()].filter((s) => s.replacementId === w.person.id && s.state === "awaiting_replacement").length,
      exempt: req.exempt,
    };
  },

  async shift(session, campId, shiftId) {
    await delay();
    const w = who(session, campId);
    requireProgramme(w);
    return shiftDetail(shiftOf(campId, shiftId), w);
  },

  async claimShift(session, campId, shiftId, shiftVersion, key) {
    await delay();
    const w = who(session, campId);
    requireProgramme(w);
    return once(key, () => {
      const s = shiftOf(campId, shiftId);
      if (s.assignments.some((a) => a.userId === w.person.id)) return toShift(s, w);
      if (s.version !== shiftVersion && s.assignments.length >= s.staffing) throw conflict("shift_full", `Someone claimed the last place a moment ago. This shift has its ${s.staffing} volunteers.`, toShift(s, w));
      const st = claimState(s, w.person.id, { dutyEligible: w.dutyEligible, tz: w.tz });
      if (!st.allowed) throw conflict(st.code!, st.reason!, toShift(s, w));
      const a = { id: nextId("as"), userId: w.person.id, claimedAt: nowIso() };
      s.assignments.push(a);
      audit(s, w.person.name, "Claimed the shift");
      bump(s);
      return toShift(s, w);
    });
  },

  async releaseShift(session, campId, shiftId, reason, key) {
    await delay();
    const w = who(session, campId);
    requireProgramme(w);
    return once(key, () => {
      const db = busDb();
      const s = shiftOf(campId, shiftId);
      ownShift(w, s);
      const st = releaseState(s);
      if (!st.allowed) throw conflict(st.code!, st.reason!, toShift(s, w));
      const rules = db.rules.get(s.termId);
      const insideDeadline = startMs(s) - Date.now() < (rules?.replacementDeadlineHours ?? 48) * 3_600_000;
      if (insideDeadline) {
        // Inside the replacement deadline the coordinator approves the release; the volunteer stays assigned until then.
        const id = nextId("ap");
        db.approvals.set(id, {
          id,
          campId,
          type: "release",
          requesterId: w.person.id,
          requesterName: w.person.name,
          houseNumber: houseNumberOf(w.person.id) ?? "",
          summary: `Release: ${shiftLabel(s)}${reason ? `. ${reason}` : ""}`,
          submittedAt: nowIso(),
          state: "pending",
          shiftId: s.id,
          history: [{ id: nextId("ah"), actor: w.person.name, action: "Asked to release the shift", at: nowIso() }],
          version: 1,
        });
        audit(s, w.person.name, "Asked to release the shift; waiting for the coordinator", reason);
        emit(campId, { topic: "bus:approvals", type: "bus.approvals.changed", occurredAt: nowIso(), data: {} });
        bump(s);
        return toShift(s, w);
      }
      s.assignments = s.assignments.filter((a) => a.userId !== w.person.id);
      audit(s, w.person.name, "Released the shift", reason);
      bump(s);
      return toShift(s, w);
    });
  },

  async swapCandidates(session, campId, shiftId) {
    await delay();
    const w = who(session, campId);
    requireProgramme(w);
    const s = shiftOf(campId, shiftId);
    ownShift(w, s);
    const db = busDb();
    const freed = without(s, w.person.id);
    const now = Date.now();
    return {
      items: volunteerPool(campId)
        .filter((v) => v.id !== w.person.id && !s.assignments.some((a) => a.userId === v.id))
        .map((v) => {
          const st = claimState(freed, v.id, { dutyEligible: true, skip: ["window", "quota"], tz: w.tz });
          const shifts = [...db.shifts.values()]
            .filter((x) => x.campId === campId && x.assignments.some((a) => a.userId === v.id) && startMs(x) > now)
            .sort((a, b) => startMs(a) - startMs(b))
            .slice(0, 6)
            .map((x) => ({ id: x.id, label: shiftLabel(x) }));
          return { userId: v.id, name: v.name, houseNumber: v.houseNumber, eligible: st.allowed, reason: st.reason, shifts };
        })
        .sort((a, b) => Number(b.eligible) - Number(a.eligible) || a.name.localeCompare(b.name)),
    };
  },

  async requestSwap(session, campId, shiftId, input, key) {
    await delay();
    const w = who(session, campId);
    requireProgramme(w);
    return once(key, () => {
      const db = busDb();
      const s = shiftOf(campId, shiftId);
      ownShift(w, s);
      const st = swapState(s);
      if (!st.allowed) throw conflict(st.code!, st.reason!);
      const ok = claimState(without(s, w.person.id), input.replacementUserId, { dutyEligible: true, skip: ["window", "quota"], tz: w.tz });
      if (!ok.allowed) throw conflict("replacement_ineligible", `${personName(input.replacementUserId)} can't take this shift: ${ok.reason}`);
      const id = nextId("sw");
      db.swaps.set(id, { id, campId, shiftId, requesterId: w.person.id, replacementId: input.replacementUserId, exchangeShiftId: input.exchangeShiftId, note: input.note?.trim() || undefined, state: "awaiting_replacement", createdAt: nowIso(), version: 1 });
      audit(s, w.person.name, `Asked ${personName(input.replacementUserId)} to swap`);
      bump(s);
      emit(campId, { topic: `user:${input.replacementUserId}`, type: "bus.swap.requested", occurredAt: nowIso(), data: { swapId: id } });
      return toSwap(id, w.person.id);
    });
  },

  async swaps(session, campId) {
    await delay();
    const w = who(session, campId);
    requireProgramme(w);
    const items = [...busDb().swaps.values()]
      .filter((s) => s.campId === campId && (s.requesterId === w.person.id || s.replacementId === w.person.id))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((s) => toSwap(s.id, w.person.id));
    return { items };
  },

  async respondSwap(session, campId, swapId, action, reason, key) {
    await delay();
    const w = who(session, campId);
    requireProgramme(w);
    return once(key, () => {
      const db = busDb();
      const sw = db.swaps.get(swapId);
      if (!sw || sw.campId !== campId) throw notFound();
      const s = db.shifts.get(sw.shiftId)!;
      if (action === "cancel") {
        if (sw.requesterId !== w.person.id) throw forbidden("Only the volunteer who asked can cancel this swap.");
        if (sw.state !== "awaiting_replacement" && sw.state !== "awaiting_coordinator") throw conflict("swap_closed", "This swap has already been decided.");
        sw.state = "cancelled";
        for (const a of db.approvals.values()) if (a.swapId === swapId && a.state !== "approved" && a.state !== "denied") db.approvals.delete(a.id);
        audit(s, w.person.name, "Cancelled the swap request", reason);
      } else {
        if (sw.replacementId !== w.person.id) throw forbidden("This swap was sent to someone else.");
        if (sw.state !== "awaiting_replacement") throw conflict("swap_closed", "This swap is no longer waiting for your answer.");
        if (action === "decline") {
          sw.state = "declined";
          audit(s, w.person.name, "Declined the swap", reason);
        } else {
          const ok = claimState(without(s, sw.requesterId), w.person.id, { dutyEligible: true, skip: ["window", "quota"], tz: w.tz });
          if (!ok.allowed) throw conflict(ok.code!, ok.reason!);
          sw.state = "awaiting_coordinator";
          const id = nextId("ap");
          db.approvals.set(id, {
            id,
            campId,
            type: "swap",
            requesterId: sw.requesterId,
            requesterName: personName(sw.requesterId),
            houseNumber: houseNumberOf(sw.requesterId) ?? "",
            summary: `Swap: ${shiftLabel(s)}, ${personName(sw.requesterId)} to ${personName(sw.replacementId)}`,
            submittedAt: nowIso(),
            state: "pending",
            swapId,
            history: [
              { id: nextId("ah"), actor: personName(sw.requesterId), action: `Asked ${personName(sw.replacementId)} to swap`, at: sw.createdAt },
              { id: nextId("ah"), actor: w.person.name, action: "Accepted the swap", at: nowIso() },
            ],
            version: 1,
          });
          audit(s, w.person.name, "Accepted the swap; waiting for the coordinator");
          emit(campId, { topic: "bus:approvals", type: "bus.approvals.changed", occurredAt: nowIso(), data: {} });
        }
      }
      sw.version += 1;
      bump(s);
      return toSwap(swapId, w.person.id);
    });
  },

  async checkIn(session, campId, shiftId, key) {
    await delay();
    const w = who(session, campId);
    requireProgramme(w);
    return once(key, () => {
      const s = shiftOf(campId, shiftId);
      const a = ownShift(w, s);
      const d = shiftDetail(s, w);
      if (!d.canCheckIn.allowed) throw conflict(d.canCheckIn.code!, d.canCheckIn.reason!);
      a.checkedInAt = nowIso();
      audit(s, w.person.name, "Checked in");
      bump(s);
      return toShift(s, w);
    });
  },

  async completeShift(session, campId, shiftId, key) {
    await delay();
    const w = who(session, campId);
    requireProgramme(w);
    return once(key, () => {
      const s = shiftOf(campId, shiftId);
      const a = ownShift(w, s);
      const d = shiftDetail(s, w);
      if (!d.canComplete.allowed) throw conflict(d.canComplete.code!, d.canComplete.reason!);
      a.completedAt = nowIso();
      s.credit = { status: "pending" };
      audit(s, w.person.name, "Completed the shift; waiting for verification");
      bump(s);
      return toShift(s, w);
    });
  },

  async reportIssue(session, campId, shiftId, input) {
    await delay();
    const w = who(session, campId);
    requireProgramme(w);
    const s = shiftOf(campId, shiftId);
    if (!w.coordinator && !s.assignments.some((a) => a.userId === w.person.id) && !w.personnelBusIds.includes(s.busId)) throw forbidden("Only people on this shift can report an issue.");
    if (input.description.trim().length < 10) throw validation([{ field: "description", code: "too_short", message: "Describe the issue in a sentence or two." }]);
    const id = nextId("is");
    s.issues.push({ id, category: input.category, urgency: input.urgency, description: input.description.trim(), reporter: w.person.name, at: nowIso(), status: "open" });
    audit(s, w.person.name, `Reported an issue: ${input.category}${input.urgency === "urgent" ? " (urgent)" : ""}`);
    bump(s);
    if (input.urgency === "urgent") emit(campId, { topic: "bus:approvals", type: "bus.issue.urgent", occurredAt: nowIso(), data: { shiftId } });
    return { id };
  },

  async decideCredit(session, campId, shiftId, input, ifMatch) {
    await delay();
    const w = who(session, campId);
    requireCoordinator(w);
    const s = shiftOf(campId, shiftId);
    if (Number(ifMatch) !== s.version) throw conflict("stale", "This shift changed a moment ago. Reload it before deciding.", toShift(s, w));
    if (s.credit.status !== "pending") throw conflict("credit_decided", "Credit for this shift has already been decided.");
    if (input.decision === "decline" && !input.reason?.trim()) throw validation([{ field: "reason", code: "required", message: "Give a reason for declining the credit." }]);
    s.credit = input.decision === "verify" ? { status: "verified", by: w.person.name } : { status: "declined", reason: input.reason!.trim(), by: w.person.name };
    audit(s, w.person.name, input.decision === "verify" ? "Verified the credit" : "Declined the credit", input.reason);
    bump(s);
    return toShift(s, w);
  },

  async assignVolunteer(session, campId, shiftId, input, key) {
    await delay();
    const w = who(session, campId);
    requireCoordinator(w);
    return once(key, () => {
      const s = shiftOf(campId, shiftId);
      if (s.assignments.some((a) => a.userId === input.userId)) throw conflict("already_assigned", `${personName(input.userId)} is already on this shift.`);
      const st = claimState(s, input.userId, { dutyEligible: true, skip: input.override ? ["window", "quota"] : ["window"], tz: w.tz });
      if (!st.allowed) throw conflict(st.code!, st.code === "quota_cap" ? `${personName(input.userId)} has reached the claim limit for this window. Assign anyway with a reason.` : st.reason!.replace(/^You/, personName(input.userId)), toShift(s, w));
      if (input.override && !input.reason?.trim()) throw validation([{ field: "reason", code: "required", message: "Give a reason for the override." }]);
      s.assignments.push({ id: nextId("as"), userId: input.userId, claimedAt: nowIso() });
      audit(s, w.person.name, `Assigned ${personName(input.userId)}${input.override ? " (over the claim limit)" : ""}`, input.reason);
      busDb().audit.push({ id: nextId("ba"), campId, subject: "assignments", actor: w.person.name, action: `Assigned ${personName(input.userId)} to ${shiftLabel(s)}`, reason: input.reason, at: nowIso() });
      bump(s);
      emit(campId, { topic: `user:${input.userId}`, type: "bus.shift.assigned", occurredAt: nowIso(), data: { shiftId } });
      return toShift(s, w);
    });
  },

  async removeAssignment(session, campId, shiftId, assignmentId, input) {
    await delay();
    const w = who(session, campId);
    requireCoordinator(w);
    const s = shiftOf(campId, shiftId);
    const a = s.assignments.find((x) => x.id === assignmentId);
    if (!a) throw notFound();
    if (!input.reason.trim()) throw validation([{ field: "reason", code: "required", message: "Give a reason." }]);
    const min = busDb().rules.get(s.termId)?.minStaffing ?? 1;
    if (s.assignments.length - 1 < min && !input.confirm) throw conflict("below_minimum", `Removing ${personName(a.userId)} leaves this shift below the minimum of ${min}. Confirm to remove anyway.`);
    s.assignments = s.assignments.filter((x) => x.id !== assignmentId);
    audit(s, w.person.name, `Removed ${personName(a.userId)}`, input.reason);
    busDb().audit.push({ id: nextId("ba"), campId, subject: "assignments", actor: w.person.name, action: `Removed ${personName(a.userId)} from ${shiftLabel(s)}`, reason: input.reason, at: nowIso() });
    bump(s);
    return toShift(s, w);
  },
};
