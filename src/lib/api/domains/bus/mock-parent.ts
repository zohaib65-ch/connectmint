// Bus mock, parent side: context (GET /bus/me), dashboard, rides with cutoff, enrollment and change requests.
import "server-only";
import type { Session } from "../../contract";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { delay } from "../../mock/core";
import { emit, store } from "../../mock/store";
import { at, todayIn, weekdayOf, type StoredRider } from "../../mock/seeds/bus";
import { addDaysToLocalDate } from "@/lib/format/date";
import type { BusApi } from "./contract";
import type { Direction, Enrollment, EnrollmentChild, Ride, WindowState } from "./types";
import { WEEKDAYS } from "./types";
import { blackoutOn, busDb, currentTerm, nextId, notParticipant, nowIso, once, personName, requireProgramme, requiredShifts, rosterChange, routeName, stopOf, who, type Who } from "./mock-shared";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

/** Buses the caller follows (live alerts and the channel reach only these). */
export function followedBuses(w: Who): string[] {
  const db = busDb();
  const termBuses = [...db.buses.values()].filter((b) => b.campId === w.camp.id && b.termId === w.term?.id).map((b) => b.id);
  if (w.coordinator || w.dutyEligible) return termBuses;
  const ids = new Set<string>(w.personnelBusIds);
  if (w.busStatus === "participant" && w.household) for (const r of db.riders) if (r.householdId === w.household.id && r.active && r.busId) ids.add(r.busId);
  return termBuses.filter((id) => ids.has(id));
}

/** Realtime: a bus topic reaches only that bus's families and authorised participants. */
export function busTopicAllowed(session: Session, campId: string, topic: string): boolean {
  try {
    const w = who(session, campId);
    const m = /^bus:([^:]+):/.exec(topic);
    if (!m) return w.coordinator || w.dutyEligible || w.busStatus === "participant" || w.personnelBusIds.length > 0;
    return followedBuses(w).includes(m[1]!);
  } catch {
    return false;
  }
}

function householdRiders(w: Who): StoredRider[] {
  if (!w.household) return [];
  return busDb().riders.filter((r) => r.householdId === w.household!.id && r.active && r.termId === w.term?.id);
}

function stopInfo(stopId: string | undefined, direction: Direction) {
  for (const r of busDb().routes.values()) {
    const s = r.stops.find((x) => x.id === stopId);
    if (s) return { id: s.id, name: s.name, time: (direction === "am" ? s.amTime : s.pmTime) ?? s.amTime ?? s.pmTime ?? "" };
  }
  return { id: stopId ?? "", name: "Stop to be confirmed", time: "" };
}

function latestLive(busId: string, date: string) {
  return busDb()
    .live.filter((l) => l.busId === busId && l.date === date && !l.retracted)
    .sort((a, b) => b.postedAt.localeCompare(a.postedAt))[0];
}

export function toLive(l: ReturnType<typeof latestLive>) {
  if (!l) return undefined;
  return { id: l.id, busId: l.busId, date: l.date, direction: l.direction, type: l.type, message: l.message, delayMinutes: l.delayMinutes, routeChange: l.routeChange, actor: { id: l.actorId, name: l.actorName }, postedAt: l.postedAt, corrected: l.corrected, retracted: l.retracted, version: l.version };
}

const rideId = (riderId: string, date: string, direction: Direction) => `${riderId}~${date}~${direction}`;
function parseRide(id: string) {
  const [riderId, date, direction] = id.split("~");
  if (!riderId || !date || (direction !== "am" && direction !== "pm")) throw notFound();
  return { riderId, date, direction: direction as Direction };
}

function cutoffAt(campId: string, termId: string, date: string, direction: Direction) {
  const t = busDb().terms.get(termId)!;
  const c = direction === "am" ? t.amCutoff : t.pmCutoff;
  return at(campId, addDaysToLocalDate(date, c.dayOffset), c.time);
}

function holidayOn(campId: string, date: string) {
  return busDb().holidays.find((h) => h.campId === campId && h.date === date)?.name;
}

function toRide(r: StoredRider, date: string, direction: Direction): Ride {
  const db = busDb();
  const att = db.attendance.get(db.rideKey(r.id, date, direction));
  const term = db.terms.get(r.termId)!;
  const blocked = blackoutOn(r.campId, date) ?? holidayOn(r.campId, date);
  return {
    id: rideId(r.id, date, direction),
    child: { id: r.id, firstName: r.firstName },
    date,
    direction,
    busId: r.busId,
    busName: r.busId ? db.buses.get(r.busId)?.name : undefined,
    stop: stopInfo(stopOf(r, direction), direction),
    status: att?.status ?? "riding",
    late: att?.late ?? false,
    reasonCode: att?.reasonLabel ? slug(att.reasonLabel) : undefined,
    reasonLabel: att?.reasonLabel,
    cutoffAt: cutoffAt(r.campId, r.termId, date, direction),
    afterCutoffPolicy: term.afterCutoffPolicy,
    blockedDate: blocked ? { reason: blocked.replace(/^School holiday: /, "") } : undefined,
    version: att?.version ?? 1,
  };
}

function scheduled(r: StoredRider, date: string, direction: Direction) {
  const wd = weekdayOf(date);
  if (!wd) return false;
  const ex = busDb().enrollments.get(r.householdId)?.exceptions.find((e) => e.childId === r.id && e.date === date && (e.direction === direction || e.direction === "both"));
  if (ex) return ex.ride === "riding";
  return (direction === "am" ? r.am : r.pm).includes(wd);
}

function windowState(campId: string): WindowState {
  const t = currentTerm(campId);
  if (!t || t.status !== "published") return "unpublished";
  const today = todayIn(campId);
  if (today >= t.window.opensOn && (today < t.window.closesOn || (today === t.window.closesOn && Date.now() <= Date.parse(at(campId, today, t.window.closesAt))))) return "open";
  if (t.lateUntil && today <= t.lateUntil) return "late";
  return "closed";
}

function requireGuardian(w: Who) {
  if (!w.guardian) throw forbidden("Only a guardian in your household can change bus enrollment and rides.");
}

const draftFromEnrollment = (w: Who): Enrollment => {
  const db = busDb();
  const hh = w.household!;
  const draft = db.drafts.get(hh.id);
  if (draft) return { ...structuredClone(draft.draft), status: "draft", version: draft.version, updatedBy: draft.updatedBy };
  const enr = db.enrollments.get(hh.id);
  const riders = householdRiders(w);
  const children: EnrollmentChild[] = hh.children.map((c) => {
    const r = riders.find((x) => x.id === c.id);
    return { childId: c.id, firstName: c.firstName, included: Boolean(r), schoolId: r?.schoolId ?? "", grade: r?.grade ?? "", am: r ? [...r.am] : [...WEEKDAYS], pm: r ? [...r.pm] : [...WEEKDAYS], amStopId: r?.amStopId, pmStopId: r?.pmStopId };
  });
  if (!enr) return { children, exceptions: [], contacts: [], status: w.busStatus === "declined" || w.busStatus === "private_transport" ? "declined" : "none", version: 0 };
  return { children, exceptions: structuredClone(enr.exceptions), contacts: structuredClone(enr.contacts), duty: structuredClone(enr.duty), status: enr.status, submittedAt: enr.submittedAt, version: enr.version };
};

/** Picks a bus serving the stop with a seat on every day the child rides; undefined when all are full. */
function busForStop(campId: string, termId: string, stopId: string | undefined, child: { am: string[]; pm: string[] }) {
  const db = busDb();
  const route = [...db.routes.values()].find((r) => r.campId === campId && r.stops.some((s) => s.id === stopId));
  if (!route) return undefined;
  for (const b of [...db.buses.values()].filter((x) => x.termId === termId && x.routeId === route.id)) {
    const seats = db.vehicles.get(b.vehicleId)?.seats ?? 0;
    const full = (["am", "pm"] as const).some((d) => (d === "am" ? child.am : child.pm).some((wd) => db.riders.filter((r) => r.active && r.busId === b.id && (d === "am" ? r.am : r.pm).includes(wd as never)).length >= seats));
    if (!full) return b.id;
  }
  return undefined;
}

export const busParentMock: Pick<
  BusApi,
  | "busContext"
  | "busDashboard"
  | "busRides"
  | "setAttendance"
  | "rideHistory"
  | "enrollmentOptions"
  | "enrollment"
  | "saveEnrollmentDraft"
  | "submitEnrollment"
  | "declineBus"
  | "changeRequests"
  | "createChangeRequest"
  | "withdrawChangeRequest"
> = {
  async busContext(session, campId) {
    await delay();
    const w = who(session, campId);
    const db = busDb();
    const ids = followedBuses(w);
    return {
      busStatus: w.busStatus,
      guardian: w.guardian,
      dutyEligible: w.dutyEligible,
      coordinator: w.coordinator,
      termManager: w.termManager,
      personnelBusIds: w.personnelBusIds,
      busIds: ids,
      buses: ids.map((id) => {
        const b = db.buses.get(id)!;
        return { id, name: b.name, routeName: routeName(b.routeId) };
      }),
      term: w.term ? { id: w.term.id, name: w.term.name, status: w.term.status, startDate: w.term.startDate, endDate: w.term.endDate } : undefined,
      aiAvailable: w.features.includes("ai"),
    };
  },

  async busDashboard(session, campId) {
    await delay();
    const w = who(session, campId);
    if (w.busStatus !== "participant" || !w.term) throw notParticipant();
    const db = busDb();
    const riders = householdRiders(w);
    const enr = w.enrollment;
    const today = todayIn(campId);
    const req = requiredShifts(w.household!.id, w.term.id);
    const reduced = [...db.exemptions.values()].some((x) => x.householdId === w.household!.id && x.status === "active" && (x.type === "reduced" || x.type === "hardship"));
    const duty = enr?.dutyStatus === "exemption_approved" ? "exemption_approved" : enr?.dutyStatus === "exemption_pending" ? "exemption_pending" : reduced ? "reduced_quota" : enr?.duty.choice === "opt_in" ? "opted_in" : "none";
    const claimed = [...db.shifts.values()].some((s) => s.termId === w.term!.id && s.assignments.some((a) => w.household!.adultIds.includes(a.userId)));
    const busIds = [...new Set(riders.map((r) => r.busId).filter((x): x is string => Boolean(x)))];
    return {
      term: { id: w.term.id, name: w.term.name, startDate: w.term.startDate, endDate: w.term.endDate, afterCutoffPolicy: w.term.afterCutoffPolicy },
      enrollment: {
        status: enr?.status ?? "none",
        children: riders.map((r) => ({ id: r.id, firstName: r.firstName, busName: r.busId ? db.buses.get(r.busId)?.name : undefined, routeName: r.busId ? routeName(db.buses.get(r.busId)!.routeId) : undefined })),
        amStop: riders[0] ? stopInfo(riders[0].amStopId, "am").name : undefined,
        pmStop: riders[0] ? stopInfo(riders[0].pmStopId, "pm").name : undefined,
        duty,
      },
      today: busIds
        .map((busId) => {
          const b = db.buses.get(busId)!;
          const directions = (["am", "pm"] as const).filter((d) => riders.some((r) => r.busId === busId && scheduled(r, today, d)));
          return { busId, busName: b.name, routeName: routeName(b.routeId), directions: [...directions], current: toLive(latestLive(busId, today)) };
        })
        .filter((t) => t.directions.length),
      canChangeRides: w.guardian,
      showDuty: !(req.exempt && !claimed),
    };
  },

  async busRides(session, campId, query) {
    await delay();
    const w = who(session, campId);
    if (w.busStatus !== "participant" || !w.term) throw notParticipant();
    const db = busDb();
    const riders = householdRiders(w);
    const days = Math.min(20, Math.max(1, query.days ?? 10));
    let date = query.from && /^\d{4}-\d{2}-\d{2}$/.test(query.from) ? query.from : todayIn(campId);
    const items: Ride[] = [];
    let n = 0;
    while (n < days && date <= w.term.endDate) {
      if (weekdayOf(date)) {
        n += 1;
        for (const direction of ["am", "pm"] as const) for (const r of riders) if (scheduled(r, date, direction)) items.push(toRide(r, date, direction));
      }
      date = addDaysToLocalDate(date, 1);
    }
    const rules = db.rules.get(w.term.id);
    return {
      items,
      nextFrom: date <= w.term.endDate ? date : undefined,
      reasons: (rules?.notRidingReasons ?? ["Sick", "Appointment", "Family trip", "Other"]).map((label) => ({ id: slug(label), label, needsNote: label === "Other" })),
    };
  },

  async setAttendance(session, campId, id, input, key) {
    await delay();
    const w = who(session, campId);
    if (w.busStatus !== "participant") throw notParticipant();
    requireGuardian(w);
    return once(key, () => {
      const db = busDb();
      const { riderId, date, direction } = parseRide(id);
      const r = householdRiders(w).find((x) => x.id === riderId);
      if (!r || !scheduled(r, date, direction)) throw notFound();
      const blocked = blackoutOn(campId, date) ?? holidayOn(campId, date);
      if (blocked) throw conflict("blocked_date", `No buses run on this date: ${blocked.replace(/^School holiday: /, "")}.`);
      const reasons = db.rules.get(r.termId)?.notRidingReasons ?? [];
      const reasonLabel = input.status === "not_riding" ? reasons.find((x) => slug(x) === input.reasonCode) : undefined;
      if (input.status === "not_riding" && !reasonLabel) throw validation([{ field: "reasonCode", code: "required", message: "Choose a reason." }]);
      if (reasonLabel === "Other" && !input.note?.trim()) throw validation([{ field: "note", code: "required", message: "Add a short note for Other." }]);
      const cutoff = Date.parse(cutoffAt(campId, r.termId, date, direction));
      const term = db.terms.get(r.termId)!;
      const late = Date.now() > cutoff;
      if (late && term.afterCutoffPolicy === "block") throw conflict("cutoff_passed", `Changes for this ride closed at the cutoff. Call your bus coordinator for urgent changes.`, toRide(r, date, direction));
      const k = db.rideKey(r.id, date, direction);
      const cur = db.attendance.get(k) ?? { status: "riding" as const, late: false, version: 1, history: [] };
      cur.status = input.status;
      cur.reasonLabel = reasonLabel;
      cur.note = input.note?.trim() || undefined;
      cur.late = late;
      cur.version += 1;
      cur.history.unshift({ id: nextId("rh"), status: input.status, reasonLabel, note: cur.note, late, actor: w.person.name, at: nowIso() });
      db.attendance.set(k, cur);
      if (r.busId) {
        const m = db.manifests.get(db.manifestKey(r.busId, date, direction));
        const st = m?.states.get(r.id);
        if (st && (st.status === "expected" || st.status === "not_riding")) m!.states.delete(r.id);
        emit(campId, { topic: `bus:${r.busId}:manifest`, type: "bus.manifest.attendance", occurredAt: nowIso(), data: { busId: r.busId, date, direction, late } });
      }
      return toRide(r, date, direction);
    });
  },

  async rideHistory(session, campId, id) {
    await delay();
    const w = who(session, campId);
    if (w.busStatus !== "participant") throw notParticipant();
    const { riderId, date, direction } = parseRide(id);
    if (!householdRiders(w).some((r) => r.id === riderId)) throw notFound();
    const db = busDb();
    return { items: [...(db.attendance.get(db.rideKey(riderId, date, direction))?.history ?? [])] };
  },

  async enrollmentOptions(session, campId) {
    await delay();
    const w = who(session, campId);
    if (!w.household || w.busStatus === "not_eligible") throw notParticipant();
    requireGuardian(w);
    const db = busDb();
    const term = currentTerm(campId);
    if (!term) throw problem(404, "no_term", "No bus term", "There's no bus term set up yet.");
    const state = windowState(campId);
    const rules = db.rules.get(term.id);
    const riders = householdRiders(w);
    const termRoutes = new Set([...db.buses.values()].filter((b) => b.termId === term.id).map((b) => b.routeId));
    return {
      term: { id: term.id, name: term.name, startDate: term.startDate, endDate: term.endDate },
      window: { ...term.window, lateUntil: term.lateUntil, state },
      children: w.household.children.filter((c) => c.age >= 4 && c.age <= 18).map((c) => {
        const r = riders.find((x) => x.id === c.id);
        return { id: c.id, firstName: c.firstName, schoolId: r?.schoolId, grade: r?.grade ?? c.grade };
      }),
      schools: db.schools.filter((s) => s.campId === campId).map((s) => ({ id: s.id, name: s.name })),
      grades: term.grades,
      stops: [...db.routes.values()].filter((r) => termRoutes.has(r.id) && !r.deleted).flatMap((r) => r.stops.map((s) => ({ id: s.id, name: s.name, routeName: r.name, amTime: s.amTime, pmTime: s.pmTime }))),
      reasonCodes: [...db.reasonCodes.values()].filter((c) => c.campId === campId && c.active && c.appliesTo.includes("exemption")).map((c) => ({ id: c.id, name: c.name })),
      adults: w.household.adultIds.map((id) => ({ id, name: personName(id) })),
      quotaPreview: [1, 2, 3].map((n) => ({ children: n, shifts: rules?.tiers.find((t) => t.condition === (n >= 3 ? "children_3plus" : `children_${n}`))?.shifts ?? rules?.requiredShifts ?? 0 })),
      termsSlug: term.termsSlug,
      busStatus: w.busStatus,
      guardian: w.guardian,
    };
  },

  async enrollment(session, campId) {
    await delay();
    const w = who(session, campId);
    if (!w.household || w.busStatus === "not_eligible") throw notParticipant();
    return draftFromEnrollment(w);
  },

  async saveEnrollmentDraft(session, campId, draft, ifMatch) {
    await delay();
    const w = who(session, campId);
    if (!w.household || w.busStatus === "not_eligible") throw notParticipant();
    requireGuardian(w);
    const db = busDb();
    const cur = db.drafts.get(w.household.id);
    if (cur && ifMatch && Number(ifMatch) !== cur.version)
      throw problem(412, "precondition_failed", "Changed elsewhere", `${cur.updatedBy} saved this enrollment a moment ago. Reload to see their changes.`, { current: { ...cur.draft, status: "draft", version: cur.version } } as never);
    const version = (cur?.version ?? 0) + 1;
    db.drafts.set(w.household.id, { householdId: w.household.id, draft: structuredClone(draft), version, updatedBy: w.person.name });
    return { ...structuredClone(draft), status: "draft", version, updatedBy: w.person.name };
  },

  async submitEnrollment(session, campId, input, key) {
    await delay();
    const w = who(session, campId);
    if (!w.household || w.busStatus === "not_eligible") throw notParticipant();
    requireGuardian(w);
    return once(key, () => {
      const db = busDb();
      const hh = w.household!;
      const term = currentTerm(campId)!;
      const state = windowState(campId);
      if (state === "unpublished") throw conflict("term_not_published", "Enrollment opens when the term is published.");
      if (state === "closed") throw conflict(term.lateUntil ? "late_enrollment_closed" : "window_closed", term.lateUntil ? "Late enrollment has closed for this term. Ask your bus coordinator." : "Enrollment has closed for this term. Ask your bus coordinator.");
      const draft = db.drafts.get(hh.id);
      if (!draft) throw validation([{ field: "draft", code: "required", message: "Save your enrollment before submitting." }]);
      if (draft.version !== input.draftVersion) throw conflict("draft_changed", "The enrollment changed since you reviewed it. Check it again before submitting.");
      const kids = draft.draft.children.filter((c) => c.included);
      const errors: { field: string; code: string; message: string }[] = [];
      if (!kids.length) errors.push({ field: "children", code: "required", message: "Include at least one child." });
      kids.forEach((c, i) => {
        if (!c.schoolId) errors.push({ field: `children.${i}.schoolId`, code: "required", message: `Choose ${c.firstName}'s school.` });
        if (!c.grade) errors.push({ field: `children.${i}.grade`, code: "required", message: `Choose ${c.firstName}'s grade.` });
        if (!c.am.length && !c.pm.length) errors.push({ field: `children.${i}.am`, code: "required", message: `Pick at least one ride for ${c.firstName}.` });
        if (c.am.length && !c.amStopId) errors.push({ field: `children.${i}.amStopId`, code: "required", message: `Choose ${c.firstName}'s morning stop.` });
        if (c.pm.length && !c.pmStopId) errors.push({ field: `children.${i}.pmStopId`, code: "required", message: `Choose ${c.firstName}'s afternoon stop.` });
      });
      if (!draft.draft.contacts.length) errors.push({ field: "contacts", code: "required", message: "Add an emergency contact." });
      if (!draft.draft.duty) errors.push({ field: "duty", code: "required", message: "Choose duty or ask for an exemption." });
      if (errors.length) throw validation(errors);
      const late = state === "late";
      let capacityReached = false;
      const touched = new Set<string>();
      db.riders.forEach((r) => {
        if (r.householdId === hh.id && r.termId === term.id) r.active = false;
      });
      for (const c of kids) {
        const child = hh.children.find((x) => x.id === c.childId)!;
        const existing = db.riders.find((r) => r.id === c.childId && r.termId === term.id);
        const busId = late ? undefined : busForStop(campId, term.id, c.amStopId ?? c.pmStopId, c);
        if (!late && !busId) capacityReached = true;
        const rider: StoredRider = {
          id: c.childId,
          campId,
          termId: term.id,
          householdId: hh.id,
          houseNumber: hh.houseNumber,
          childId: c.childId,
          firstName: child.firstName,
          childLabel: `${child.firstName} ${child.lastName.charAt(0)}.`,
          age: child.age,
          grade: c.grade,
          schoolId: c.schoolId,
          busId: existing?.busId ?? busId,
          am: [...c.am],
          pm: [...c.pm],
          amStopId: c.amStopId,
          pmStopId: c.pmStopId,
          active: true,
        };
        if (existing) Object.assign(existing, rider);
        else db.riders.push(rider);
        if (rider.busId) touched.add(rider.busId);
      }
      const duty = draft.draft.duty!;
      const status = late ? "late_pending" : capacityReached ? "pending_assignment" : "enrolled";
      db.enrollments.set(hh.id, {
        householdId: hh.id,
        campId,
        termId: term.id,
        status,
        exceptions: structuredClone(draft.draft.exceptions),
        contacts: structuredClone(draft.draft.contacts),
        duty: structuredClone(duty),
        dutyStatus: duty.choice === "opt_in" ? "opted_in" : "exemption_pending",
        submittedAt: nowIso(),
        version: 1,
      });
      db.drafts.delete(hh.id);
      const coreHh = store().households.find((h) => h.id === hh.id)!;
      coreHh.busStatus = "enrolled";
      const approval = (type: "late_enrollment" | "exception" | "join", summary: string) => {
        const id = nextId("ap");
        db.approvals.set(id, { id, campId, type, requesterId: w.person.id, requesterName: w.person.name, houseNumber: hh.houseNumber, summary, submittedAt: nowIso(), state: "pending", history: [{ id: nextId("ah"), actor: w.person.name, action: "Submitted the request", at: nowIso() }], version: 1 });
      };
      if (late) approval("late_enrollment", `Late enrollment: ${kids.length} ${kids.length === 1 ? "child" : "children"}, House ${hh.houseNumber}`);
      if (duty.choice === "exemption") approval("exception", `Duty exemption request: ${db.reasonCodes.get(duty.reasonCodeId)?.name ?? "reason given"}`);
      if (capacityReached) approval("join", `Waiting for a seat: House ${hh.houseNumber}, ${kids.length} ${kids.length === 1 ? "child" : "children"}`);
      for (const busId of touched) rosterChange(busId, `${kids.length} ${kids.length === 1 ? "rider" : "riders"} added from House ${hh.houseNumber}`);
      db.stamp += 1;
      emit(campId, { topic: "bus:approvals", type: "bus.approvals.changed", occurredAt: nowIso(), data: {} });
      return { status: late ? "late_pending" : "enrolled", enrollmentId: `enr_${hh.id}`, capacityReached: capacityReached || undefined };
    });
  },

  async declineBus(session, campId, input) {
    await delay();
    const w = who(session, campId);
    if (!w.household || w.busStatus === "not_eligible") throw notParticipant();
    requireGuardian(w);
    if (w.busStatus === "participant") throw conflict("already_enrolled", "Your household is enrolled. Send a leave request from Bus duty instead.");
    const hh = store().households.find((h) => h.id === w.household!.id)!;
    hh.busStatus = input.reason === "private_transport" ? "private" : "declined";
    busDb().drafts.delete(hh.id);
    return { busStatus: input.reason === "private_transport" ? "private_transport" : "declined" };
  },

  async changeRequests(session, campId, status) {
    await delay();
    const w = who(session, campId);
    if (w.busStatus !== "participant") throw notParticipant();
    const db = busDb();
    const items = [...db.changeRequests.values()]
      .filter((c) => c.householdId === w.household!.id && (status === "all" || c.status === "pending"))
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
      .map((c) => ({ id: c.id, type: c.type, childId: c.childId, childName: db.riders.find((r) => r.id === c.childId)?.firstName, summary: c.summary, effectiveDate: c.effectiveDate, reason: c.reason, status: c.status, decisionReason: c.decisionReason, submittedAt: c.submittedAt, submittedBy: c.submittedBy }));
    return { items };
  },

  async createChangeRequest(session, campId, input, key) {
    await delay();
    const w = who(session, campId);
    if (w.busStatus !== "participant") throw notParticipant();
    requireGuardian(w);
    return once(key, () => {
      const db = busDb();
      const errors: { field: string; code: string; message: string }[] = [];
      if (input.effectiveDate < todayIn(campId)) errors.push({ field: "effectiveDate", code: "past", message: "Pick today or a later date." });
      if (!input.reason.trim()) errors.push({ field: "reason", code: "required", message: "Add a reason." });
      if (input.type !== "leave" && input.type !== "add_child" && !input.childId) errors.push({ field: "childId", code: "required", message: "Choose a child." });
      if (errors.length) throw validation(errors);
      if ([...db.changeRequests.values()].some((c) => c.householdId === w.household!.id && c.status === "pending" && c.type === input.type && c.childId === input.childId))
        throw conflict("request_pending", "You already have a pending request of this kind. Withdraw it first or wait for the coordinator.");
      const child = w.household!.children.find((c) => c.id === input.childId);
      const labels: Record<string, string> = { rides: "Change ride days", stop: "Change stop", add_child: "Add a child", remove_child: "Remove a child", bus: "Change bus", leave: "Leave the bus programme" };
      const stopName = input.details.amStopId ? stopInfo(input.details.amStopId, "am").name : input.details.pmStopId ? stopInfo(input.details.pmStopId, "pm").name : undefined;
      const summary = `${labels[input.type]}${child ? ` for ${child.firstName}` : ""}${stopName ? `: ${stopName}` : ""}${input.details.am ? `: AM ${input.details.am.join(", ")}` : ""}`;
      const id = nextId("cr");
      db.changeRequests.set(id, { id, campId, householdId: w.household!.id, type: input.type, childId: input.childId, summary, details: structuredClone(input.details), effectiveDate: input.effectiveDate, reason: input.reason.trim(), status: "pending", submittedAt: nowIso(), submittedBy: w.person.name });
      const apId = nextId("ap");
      db.approvals.set(apId, {
        id: apId,
        campId,
        type: input.type === "leave" ? "leave" : input.type === "add_child" ? "join" : "change",
        requesterId: w.person.id,
        requesterName: w.person.name,
        houseNumber: w.household!.houseNumber,
        summary,
        submittedAt: nowIso(),
        state: "pending",
        changeRequestId: id,
        history: [{ id: nextId("ah"), actor: w.person.name, action: "Submitted the request", at: nowIso() }],
        version: 1,
      });
      emit(campId, { topic: "bus:approvals", type: "bus.approvals.changed", occurredAt: nowIso(), data: {} });
      const c = db.changeRequests.get(id)!;
      return { id, type: c.type, childId: c.childId, childName: child?.firstName, summary, effectiveDate: c.effectiveDate, reason: c.reason, status: c.status, submittedAt: c.submittedAt, submittedBy: c.submittedBy };
    });
  },

  async withdrawChangeRequest(session, campId, requestId) {
    await delay();
    const w = who(session, campId);
    requireProgramme(w);
    const db = busDb();
    const c = db.changeRequests.get(requestId);
    if (!c || c.householdId !== w.household?.id) throw notFound();
    if (c.status !== "pending") throw conflict("already_decided", "This request has already been decided.");
    c.status = "withdrawn";
    for (const a of db.approvals.values()) if (a.changeRequestId === requestId && a.state === "pending") db.approvals.delete(a.id);
  },
};
