// Bus mock, coordinator setup: dashboard (BUS-09), terms (BUS-10), rules and exemptions (BUS-11), routes, vehicles,
// term buses and the capacity-based assignment proposal (BUS-12).
import "server-only";
import { conflict, notFound, validation } from "../../errors";
import { delay } from "../../mock/core";
import { store } from "../../mock/store";
import { todayIn, type StoredRider, type StoredTerm } from "../../mock/seeds/bus";
import { addDaysToLocalDate } from "@/lib/format/date";
import type { BusApi } from "./contract";
import type { CountRow, Direction, Proposal, Route, Rules, Term, TermBus, Weekday } from "./types";
import { WEEKDAYS } from "./types";
import { busDb, currentTerm, endMs, nextId, nowIso, requireCoordinator, requireTermManager, requiredShifts, ridersFor, rosterChange, termOf, who } from "./mock-shared";
import { volunteerPool } from "./mock-duty";

const WD_LABEL: Record<Weekday, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday" };
const ver = (v: string | undefined) => Number(v ?? NaN);

function toTerm(t: StoredTerm): Term {
  const { campId: _c, termsSlug: _s, ...rest } = t; void _c; void _s;
  return structuredClone(rest);
}

const activeRiders = (termId: string) => busDb().riders.filter((r) => r.termId === termId && r.active);
const seatsOf = (busId: string) => {
  const db = busDb();
  return db.vehicles.get(db.buses.get(busId)?.vehicleId ?? "")?.seats ?? 0;
};
const ridesOn = (r: StoredRider, wd: Weekday, d: Direction) => (d === "am" ? r.am : r.pm).includes(wd);

function rows<K extends string>(riders: StoredRider[], keyOf: (r: StoredRider) => K | K[] | undefined, label: (k: K) => string, order?: K[]): CountRow[] {
  const map = new Map<K, { kids: Set<string>; hh: Set<string> }>();
  for (const r of riders) {
    const ks = keyOf(r);
    for (const k of Array.isArray(ks) ? ks : ks ? [ks] : []) {
      const e = map.get(k) ?? { kids: new Set(), hh: new Set() };
      e.kids.add(r.id);
      e.hh.add(r.householdId);
      map.set(k, e);
    }
  }
  const keys = order ? order.filter((k) => map.has(k)) : [...map.keys()].sort();
  return keys.map((k) => ({ label: label(k), children: map.get(k)!.kids.size, households: map.get(k)!.hh.size }));
}

function busRequirements(termId: string, campId: string): string[] {
  const db = busDb();
  const rules = [...(db.supervision.get(campId) ?? [])].sort((a, b) => a.underAge - b.underAge);
  return [...db.buses.values()]
    .filter((b) => b.termId === termId)
    .flatMap((b) => {
      const ages = activeRiders(termId).filter((r) => r.busId === b.id).map((r) => r.age);
      if (!ages.length) return [];
      const youngest = Math.min(...ages);
      const rule = rules.find((x) => youngest < x.underAge);
      return rule ? [`${b.name}: youngest rider is ${youngest}, so ${rule.adults} adults must be on board.`] : [];
    });
}

function toTermBus(b: { id: string; name: string; routeId: string; vehicleId: string; version: number; campId: string; termId: string }): TermBus {
  const db = busDb();
  const ages = activeRiders(b.termId).filter((r) => r.busId === b.id).map((r) => r.age);
  const youngest = ages.length ? Math.min(...ages) : undefined;
  const rule = [...(db.supervision.get(b.campId) ?? [])].sort((a, c) => a.underAge - c.underAge).find((x) => youngest !== undefined && youngest < x.underAge);
  const v = db.vehicles.get(b.vehicleId);
  return { id: b.id, name: b.name, routeId: b.routeId, routeName: db.routes.get(b.routeId)?.name ?? "Route", vehicleId: b.vehicleId, vehicleName: v?.name ?? "Vehicle", capacity: v?.seats ?? 0, youngestAge: youngest, adultsRequired: rule?.adults ?? 1, version: b.version };
}

function toRoute(id: string): Route {
  const db = busDb();
  const r = db.routes.get(id)!;
  const term = currentTerm(r.campId);
  return {
    id: r.id,
    name: r.name,
    etaEnabled: r.etaEnabled,
    stops: r.stops.map((s) => ({ ...s, riders: db.riders.filter((x) => x.active && x.termId === term?.id && (x.amStopId === s.id || x.pmStopId === s.id)).length })),
    usedBy: [...db.buses.values()].filter((b) => b.routeId === id).map((b) => b.name),
    version: r.version,
  };
}

/** Capacity-based assignment: keep each rider on their bus when it has a seat on every ride, otherwise the next bus on the route. */
function buildProposal(termId: string, version: number): Proposal & { stamp: number } {
  const db = busDb();
  const buses = [...db.buses.values()].filter((b) => b.termId === termId);
  const load = new Map<string, number>();
  const key = (busId: string, wd: Weekday, d: Direction) => `${busId}:${wd}:${d}`;
  const fits = (r: StoredRider, busId: string) => WEEKDAYS.every((wd) => (["am", "pm"] as const).every((d) => !ridesOn(r, wd, d) || (load.get(key(busId, wd, d)) ?? 0) < seatsOf(busId)));
  const take = (r: StoredRider, busId: string) => WEEKDAYS.forEach((wd) => (["am", "pm"] as const).forEach((d) => ridesOn(r, wd, d) && load.set(key(busId, wd, d), (load.get(key(busId, wd, d)) ?? 0) + 1)));
  const placements: Proposal["placements"] = [];
  const unplaced: Proposal["unplaced"] = [];
  const routeOfStop = (stopId?: string) => [...db.routes.values()].find((x) => x.stops.some((s) => s.id === stopId))?.id;
  const riders = [...activeRiders(termId)].sort((a, b) => a.age - b.age);
  for (const r of riders) {
    const routeId = routeOfStop(r.amStopId ?? r.pmStopId);
    const options = buses.filter((b) => b.routeId === routeId).sort((a, b) => Number(b.id === r.busId) - Number(a.id === r.busId));
    const pick = options.find((b) => fits(r, b.id)) ?? buses.filter((b) => b.routeId !== routeId).find((b) => fits(r, b.id));
    if (pick) {
      take(r, pick.id);
      placements.push({ enrollmentChildId: r.id, childLabel: r.childLabel, busId: pick.id });
    } else {
      const full = WEEKDAYS.find((wd) => (["am", "pm"] as const).some((d) => ridesOn(r, wd, d)));
      unplaced.push({ enrollmentChildId: r.id, childLabel: r.childLabel, grade: r.grade, reason: options.length ? `No seat on ${db.routes.get(routeId!)?.name ?? "the route"} on ${WD_LABEL[full ?? "mon"]}.` : "No bus serves this stop yet." });
    }
  }
  return {
    version,
    createdAt: nowIso(),
    totalRiders: riders.length,
    buses: buses.map((b) => ({ busId: b.id, busName: b.name, capacity: seatsOf(b.id), cells: WEEKDAYS.flatMap((wd) => (["am", "pm"] as const).map((d) => ({ weekday: wd, direction: d, riders: load.get(key(b.id, wd, d)) ?? 0 }))) })),
    unplaced,
    placements,
    stamp: db.stamp,
  };
}

function recount(p: Proposal & { stamp: number }, termId: string) {
  const byId = new Map(activeRiders(termId).map((r) => [r.id, r]));
  for (const b of p.buses)
    b.cells = WEEKDAYS.flatMap((wd) =>
      (["am", "pm"] as const).map((d) => ({ weekday: wd, direction: d, riders: p.placements.filter((x) => x.busId === b.busId && byId.get(x.enrollmentChildId) && ridesOn(byId.get(x.enrollmentChildId)!, wd, d)).length })),
    );
}

const auditRules = (campId: string, actor: string, action: string, reason?: string, subject: "rules" | "exemptions" | "assignments" = "rules") =>
  busDb().audit.push({ id: nextId("ba"), campId, subject, actor, action, reason, at: nowIso() });

export const busCoordMock: Pick<
  BusApi,
  | "coordinatorDashboard"
  | "terms"
  | "createTerm"
  | "term"
  | "updateTerm"
  | "termPlanning"
  | "publishTerm"
  | "closeTerm"
  | "rules"
  | "previewRules"
  | "saveRules"
  | "exemptions"
  | "grantExemption"
  | "updateExemption"
  | "revokeExemption"
  | "reasonCodes"
  | "saveReasonCode"
  | "busAudit"
  | "routes"
  | "saveRoute"
  | "deleteRoute"
  | "saveStop"
  | "deleteStop"
  | "reorderStops"
  | "saveSupervision"
  | "vehicles"
  | "saveVehicle"
  | "termBuses"
  | "saveTermBus"
  | "proposal"
  | "generateProposal"
  | "moveInProposal"
  | "confirmProposal"
> = {
  async coordinatorDashboard(session, campId, q) {
    await delay();
    const w = who(session, campId);
    requireCoordinator(w);
    const db = busDb();
    const terms = [...db.terms.values()].filter((t) => t.campId === campId);
    const term = q.termId ? termOf(campId, q.termId) : currentTerm(campId);
    const base = {
      terms: terms.map((t) => ({ id: t.id, name: t.name, status: t.status })),
      grades: term?.grades ?? [],
    };
    if (!term)
      return { ...base, stats: { children: 0, households: 0, volunteersAvailable: 0, pendingApprovals: 0, openDiscrepancies: 0, understaffed: 0 }, today: [], discrepancies: [], totals: { bySchool: [], byGrade: [], byRoute: [], byWeekday: [], byDirection: [], byHousehold: [] }, demand: [], occupancy: [], gaps: [], busRequirements: [], volunteerAvailability: [] };
    const riders = activeRiders(term.id).filter((r) => !q.grade || r.grade === q.grade);
    const buses = [...db.buses.values()].filter((b) => b.termId === term.id);
    const today = todayIn(campId);
    const now = Date.now();
    const horizon = addDaysToLocalDate(today, 14);
    const upcoming = [...db.shifts.values()].filter((s) => s.termId === term.id && s.date >= today && s.date <= horizon && !s.blockedReason && !s.cancelled && endMs(s) > now);
    const under = upcoming.filter((s) => s.assignments.length < s.staffing);
    const demand = buses.flatMap((b) => WEEKDAYS.flatMap((wd) => (["am", "pm"] as const).map((d) => ({ busId: b.id, busName: b.name, weekday: wd, direction: d, riders: riders.filter((r) => r.busId === b.id && ridesOn(r, wd, d)).length, capacity: seatsOf(b.id) }))));
    const unassigned = riders.filter((r) => !r.busId);
    const gaps: { label: string; detail: string; kind: "capacity" | "staffing" }[] = [
      ...demand.filter((d) => d.riders > d.capacity).map((d) => ({ label: `${d.busName} ${WD_LABEL[d.weekday]} ${d.direction.toUpperCase()}`, detail: `${d.riders} riders for ${d.capacity} seats`, kind: "capacity" as const })),
      ...(unassigned.length ? [{ label: "Waiting for a bus", detail: `${unassigned.length} ${unassigned.length === 1 ? "rider has" : "riders have"} no bus yet`, kind: "capacity" as const }] : []),
      ...under.slice(0, 8).map((s) => ({ label: `${db.buses.get(s.busId)!.name} ${s.direction.toUpperCase()}, ${s.date}`, detail: `${s.assignments.length} of ${s.staffing} volunteers`, kind: "staffing" as const })),
    ];
    const pool = volunteerPool(campId);
    const nextWeek = WEEKDAYS.map((wd) => {
      const days = upcoming.filter((s) => {
        const d = new Date(`${s.date}T12:00:00Z`).getUTCDay();
        return WEEKDAYS[d - 1] === wd && s.date <= addDaysToLocalDate(today, 7);
      });
      const busy = new Set(days.flatMap((s) => s.assignments.map((a) => a.userId)));
      return { label: WD_LABEL[wd], available: pool.filter((p) => !busy.has(p.id)).length, needed: days.reduce((n, s) => n + Math.max(0, s.staffing - s.assignments.length), 0) };
    });
    const hhRows = new Map<string, number>();
    for (const r of riders) hhRows.set(`House ${r.houseNumber}`, (hhRows.get(`House ${r.houseNumber}`) ?? 0) + 1);
    return {
      ...base,
      term: { id: term.id, name: term.name, status: term.status },
      stats: {
        children: riders.length,
        households: new Set(riders.map((r) => r.householdId)).size,
        volunteersAvailable: pool.length,
        pendingApprovals: [...db.approvals.values()].filter((a) => a.campId === campId && (a.state === "pending" || a.state === "awaiting_replacement")).length,
        openDiscrepancies: db.discrepancies.filter((d) => d.campId === campId && d.status === "open").length,
        understaffed: under.length,
      },
      today: buses.flatMap((b) =>
        (["am", "pm"] as const).map((d) => {
          const m = db.manifests.get(db.manifestKey(b.id, today, d));
          const s = db.shifts.get(`sh_${b.id}_${today}_${d}`);
          const status = db.live.filter((l) => l.busId === b.id && l.date === today && l.direction === d && !l.retracted).sort((x, y) => y.postedAt.localeCompare(x.postedAt))[0]?.type;
          return { busId: b.id, busName: b.name, direction: d, status, boarded: m ? [...m.states.values()].filter((x) => x.status === "boarded" || x.status === "dropped_off").length : 0, expected: ridersFor(b.id, today, d).length, staffing: { required: s?.staffing ?? 0, filled: s?.assignments.length ?? 0 }, shiftId: s?.id };
        }),
      ),
      discrepancies: db.discrepancies
        .filter((d) => d.campId === campId && d.status === "open")
        .sort((a, b) => b.at.localeCompare(a.at))
        .map(({ campId: _c, ...d }) => (void _c, d)),
      totals: {
        bySchool: rows(riders, (r) => r.schoolId, (k) => db.schools.find((s) => s.id === k)?.name ?? k),
        byGrade: rows(riders, (r) => r.grade, (k) => k, term.grades),
        byRoute: rows(riders, (r) => (r.busId ? db.buses.get(r.busId)!.routeId : "none"), (k) => (k === "none" ? "No bus yet" : (db.routes.get(k)?.name ?? k))),
        byWeekday: rows(riders, (r) => WEEKDAYS.filter((wd) => ridesOn(r, wd, "am") || ridesOn(r, wd, "pm")), (k) => WD_LABEL[k], WEEKDAYS),
        byDirection: rows(riders, (r) => [...(r.am.length ? (["am"] as const) : []), ...(r.pm.length ? (["pm"] as const) : [])], (k) => (k === "am" ? "Morning (AM)" : "Afternoon (PM)"), ["am", "pm"]),
        byHousehold: [...hhRows.entries()].map(([label, children]) => ({ label, children })).sort((a, b) => b.children - a.children || a.label.localeCompare(b.label)),
      },
      demand,
      occupancy: buses.map((b) => {
        const cells = demand.filter((d) => d.busId === b.id);
        return { busName: b.name, capacity: seatsOf(b.id), peak: Math.max(0, ...cells.map((c) => c.riders)), average: Math.round((cells.reduce((n, c) => n + c.riders, 0) / Math.max(1, cells.length)) * 10) / 10 };
      }),
      gaps,
      busRequirements: busRequirements(term.id, campId),
      volunteerAvailability: nextWeek,
    };
  },

  async terms(session, campId) {
    await delay();
    requireCoordinator(who(session, campId));
    return { items: [...busDb().terms.values()].filter((t) => t.campId === campId).sort((a, b) => b.startDate.localeCompare(a.startDate)).map((t) => ({ id: t.id, name: t.name, status: t.status, startDate: t.startDate, endDate: t.endDate })) };
  },

  async createTerm(session, campId, input) {
    await delay();
    const w = who(session, campId);
    requireTermManager(w);
    const errors: { field: string; code: string; message: string }[] = [];
    if (!input.name.trim()) errors.push({ field: "name", code: "required", message: "Name the term." });
    if (!input.startDate || !input.endDate || input.endDate <= input.startDate) errors.push({ field: "endDate", code: "range", message: "The end date must be after the start date." });
    if (errors.length) throw validation(errors);
    const db = busDb();
    const tpl = currentTerm(campId);
    const id = nextId("term");
    const t: StoredTerm = {
      id,
      campId,
      name: input.name.trim(),
      status: "draft",
      startDate: input.startDate,
      endDate: input.endDate,
      window: { opensOn: addDaysToLocalDate(input.startDate, -30), closesOn: addDaysToLocalDate(input.startDate, -7), closesAt: "18:00" },
      grades: [...(tpl?.grades ?? [])],
      schools: [...(tpl?.schools ?? [])],
      amCutoff: tpl ? { ...tpl.amCutoff } : { dayOffset: -1, time: "20:00" },
      pmCutoff: tpl ? { ...tpl.pmCutoff } : { dayOffset: 0, time: "12:00" },
      afterCutoffPolicy: tpl?.afterCutoffPolicy ?? "block",
      timeZone: w.tz,
      termsSlug: tpl?.termsSlug ?? "bus-duty-terms",
      version: 1,
    };
    db.terms.set(id, t);
    if (tpl) {
      const r = db.rules.get(tpl.id);
      if (r) db.rules.set(id, { ...structuredClone(r), version: 1 });
    }
    return toTerm(t);
  },

  async term(session, campId, termId) {
    await delay();
    requireCoordinator(who(session, campId));
    return toTerm(termOf(campId, termId));
  },

  async updateTerm(session, campId, termId, input, ifMatch) {
    await delay();
    const w = who(session, campId);
    requireTermManager(w);
    const t = termOf(campId, termId);
    if (ver(ifMatch) !== t.version) throw conflict("stale", "Someone else saved this term. Reload to see their changes.", toTerm(t));
    if (t.status === "closed") throw conflict("term_closed", "A closed term can't be edited.");
    const errors: { field: string; code: string; message: string }[] = [];
    if (input.endDate <= input.startDate) errors.push({ field: "endDate", code: "range", message: "The end date must be after the start date." });
    if (input.window.closesOn < input.window.opensOn) errors.push({ field: "window.closesOn", code: "range", message: "The window must close after it opens." });
    if (input.lateUntil && input.lateUntil < input.window.closesOn) errors.push({ field: "lateUntil", code: "range", message: "Late enrollment must end after the window closes." });
    if (!input.grades.length) errors.push({ field: "grades", code: "required", message: "Add at least one grade." });
    if (errors.length) throw validation(errors);
    Object.assign(t, structuredClone(input), { version: t.version + 1 });
    return toTerm(t);
  },

  async termPlanning(session, campId, termId) {
    await delay();
    requireCoordinator(who(session, campId));
    const db = busDb();
    const t = termOf(campId, termId);
    const riders = activeRiders(termId).length ? activeRiders(termId) : activeRiders(currentTerm(campId)?.id ?? "");
    const buses = [...db.buses.values()].filter((b) => b.termId === termId);
    const rules = db.rules.get(termId);
    const seatsPerBus = Math.max(1, ...[...db.vehicles.values()].filter((v) => v.campId === campId && v.active).map((v) => v.seats));
    const peak = Math.max(0, ...WEEKDAYS.flatMap((wd) => (["am", "pm"] as const).map((d) => riders.filter((r) => ridesOn(r, wd, d)).length)));
    const release = db.release.get(termId);
    return {
      grades: t.grades.map((g) => ({ grade: g, children: riders.filter((r) => r.grade === g).length })),
      demandByDay: WEEKDAYS.map((wd) => ({ weekday: wd, am: riders.filter((r) => ridesOn(r, wd, "am")).length, pm: riders.filter((r) => ridesOn(r, wd, "pm")).length })),
      routeCapacity: [...db.routes.values()].filter((r) => r.campId === campId && !r.deleted).map((r) => ({ routeName: r.name, seats: [...db.buses.values()].filter((b) => b.termId === termId && b.routeId === r.id).reduce((n, b) => n + seatsOf(b.id), 0) })),
      busesNeeded: Math.ceil(peak / seatsPerBus),
      busesAssigned: buses.length,
      quotas: { requiredShifts: rules?.requiredShifts ?? 0, tiers: (rules?.tiers ?? []).map((x) => ({ label: { children_1: "1 child", children_2: "2 children", children_3plus: "3 or more children", rides_5: "5+ rides a week", rides_10: "10 rides a week" }[x.condition], shifts: x.shifts })) },
      exemptions: [...db.exemptions.values()].filter((x) => x.campId === campId && x.status === "active").length,
      readiness: [
        { key: "routes", label: "Routes and stops", done: [...db.routes.values()].some((r) => r.campId === campId && !r.deleted && r.stops.length > 0) },
        { key: "buses", label: "Buses assigned to the term", done: buses.length > 0 },
        { key: "rules", label: "Duty rules", done: Boolean(rules) },
        { key: "release", label: "Shift release settings", done: Boolean(release) },
      ],
    };
  },

  async publishTerm(session, campId, termId, ifMatch) {
    await delay();
    const w = who(session, campId);
    requireTermManager(w);
    const db = busDb();
    const t = termOf(campId, termId);
    if (ver(ifMatch) !== t.version) throw conflict("stale", "Someone else saved this term. Reload before publishing.", toTerm(t));
    if (t.status !== "draft") throw conflict("not_draft", "Only a draft term can be published.");
    const missing = [
      !db.rules.get(termId) && "duty rules",
      ![...db.buses.values()].some((b) => b.termId === termId) && "buses",
      !db.release.get(termId) && "shift release settings",
    ].filter(Boolean);
    if (missing.length) throw conflict("not_ready", `Set up ${missing.join(", ")} before publishing.`);
    const other = [...db.terms.values()].find((x) => x.campId === campId && x.status === "published" && x.id !== termId && x.endDate >= t.startDate);
    if (other) throw conflict("term_overlap", `${other.name} is still published and overlaps these dates. Close it first.`);
    t.status = "published";
    t.version += 1;
    auditRules(campId, w.person.name, `Published ${t.name}`);
    return toTerm(t);
  },

  async closeTerm(session, campId, termId, ifMatch) {
    await delay();
    const w = who(session, campId);
    requireTermManager(w);
    const t = termOf(campId, termId);
    if (ver(ifMatch) !== t.version) throw conflict("stale", "Someone else saved this term. Reload first.", toTerm(t));
    if (t.status !== "published") throw conflict("not_published", "Only a published term can be closed.");
    t.status = "closed";
    t.version += 1;
    auditRules(campId, w.person.name, `Closed ${t.name}`);
    return toTerm(t);
  },

  async rules(session, campId, termId) {
    await delay();
    requireCoordinator(who(session, campId));
    termOf(campId, termId);
    const r = busDb().rules.get(termId);
    if (!r) throw notFound();
    return structuredClone(r);
  },

  async previewRules(session, campId, termId, next) {
    await delay();
    requireCoordinator(who(session, campId));
    const db = busDb();
    termOf(campId, termId);
    const cur = db.rules.get(termId)!;
    const households = [...new Set(activeRiders(termId).map((r) => r.householdId))];
    const details: string[] = [];
    let changed = 0;
    let over = 0;
    for (const hh of households) {
      const before = requiredShifts(hh, termId).required;
      db.rules.set(termId, { ...next, version: cur.version });
      const after = requiredShifts(hh, termId).required;
      db.rules.set(termId, cur);
      if (before === after) continue;
      changed += 1;
      const claimed = [...db.shifts.values()].filter((s) => s.termId === termId && s.assignments.some((a) => a.userId && store().people.find((p) => p.id === a.userId)?.memberships.some((m) => m.householdId === hh))).length;
      const house = activeRiders(termId).find((r) => r.householdId === hh)?.houseNumber;
      if (claimed > after) over += 1;
      details.push(`House ${house}: ${before} to ${after} shifts${claimed > after ? ` (already holds ${claimed})` : ""}`);
    }
    return { householdsChanged: changed, overClaimed: over, details: details.slice(0, 12) };
  },

  async saveRules(session, campId, termId, next, ifMatch) {
    await delay();
    const w = who(session, campId);
    requireTermManager(w);
    termOf(campId, termId);
    const db = busDb();
    const cur = db.rules.get(termId)!;
    if (ver(ifMatch) !== cur.version) throw conflict("stale", "Someone else saved the rules. Reload to see their changes.", cur);
    const errors: { field: string; code: string; message: string }[] = [];
    if (next.requiredShifts < 0 || next.requiredShifts > 40) errors.push({ field: "requiredShifts", code: "range", message: "Use a number from 0 to 40." });
    if (next.minStaffing < 1) errors.push({ field: "minStaffing", code: "range", message: "At least one volunteer per shift." });
    if (!next.notRidingReasons.length) errors.push({ field: "notRidingReasons", code: "required", message: "Keep at least one Not riding reason." });
    if (errors.length) throw validation(errors);
    const saved: Rules = { ...structuredClone(next), version: cur.version + 1 };
    db.rules.set(termId, saved);
    db.stamp += 1;
    auditRules(campId, w.person.name, "Updated the duty rules");
    return structuredClone(saved);
  },

  async exemptions(session, campId, q) {
    await delay();
    requireCoordinator(who(session, campId));
    const db = busDb();
    const today = todayIn(campId);
    for (const x of db.exemptions.values()) if (x.status === "active" && x.expiresOn < today) x.status = "expired";
    const all = [...db.exemptions.values()].filter((x) => x.campId === campId && (!q.status || q.status === "all" || x.status === q.status) && (!q.type || x.type === q.type)).sort((a, b) => b.grantedAt.localeCompare(a.grantedAt));
    const page = Math.max(1, q.page ?? 1);
    const term = currentTerm(campId);
    const households = [...new Map(db.riders.filter((r) => r.campId === campId && r.termId === term?.id).map((r) => [r.householdId, { id: r.householdId, houseNumber: r.houseNumber }])).values()].sort((a, b) => a.houseNumber.localeCompare(b.houseNumber, undefined, { numeric: true }));
    return {
      items: all.slice((page - 1) * 10, page * 10).map((x) => ({ id: x.id, household: { id: x.householdId, houseNumber: x.houseNumber }, type: x.type, amount: x.amount, reasonCode: { id: x.reasonCodeId, name: db.reasonCodes.get(x.reasonCodeId)?.name ?? "Reason" }, grantedBy: x.grantedBy, grantedAt: x.grantedAt, expiresOn: x.expiresOn, status: x.status, note: x.note, revokeReason: x.revokeReason, version: x.version })),
      total: all.length,
      households,
    };
  },

  async grantExemption(session, campId, input) {
    await delay();
    const w = who(session, campId);
    requireTermManager(w);
    const db = busDb();
    const house = db.riders.find((r) => r.householdId === input.householdId)?.houseNumber;
    const errors: { field: string; code: string; message: string }[] = [];
    if (!house) errors.push({ field: "householdId", code: "required", message: "Choose a household." });
    if (!db.reasonCodes.get(input.reasonCodeId)) errors.push({ field: "reasonCodeId", code: "required", message: "Choose a reason code." });
    if (input.expiresOn <= todayIn(campId)) errors.push({ field: "expiresOn", code: "past", message: "Pick a future expiry date." });
    if ((input.type === "reduced" || input.type === "additional" || input.type === "hardship") && !input.amount) errors.push({ field: "amount", code: "required", message: "Enter the number of shifts." });
    if (errors.length) throw validation(errors);
    if ([...db.exemptions.values()].some((x) => x.householdId === input.householdId && x.type === input.type && x.status === "active")) throw conflict("exemption_exists", `House ${house} already has an active exemption of this type. Edit it instead.`);
    const id = nextId("ex");
    const x = { id, campId, householdId: input.householdId, houseNumber: house!, type: input.type, amount: input.amount, reasonCodeId: input.reasonCodeId, grantedBy: w.person.name, grantedAt: nowIso(), expiresOn: input.expiresOn, status: "active" as const, note: input.note?.trim() || undefined, version: 1 };
    db.exemptions.set(id, x);
    db.stamp += 1;
    auditRules(campId, w.person.name, `Granted a ${input.type.replace("_", " ")} exemption to House ${house}`, input.note, "exemptions");
    return { id, household: { id: x.householdId, houseNumber: x.houseNumber }, type: x.type, amount: x.amount, reasonCode: { id: x.reasonCodeId, name: db.reasonCodes.get(x.reasonCodeId)!.name }, grantedBy: x.grantedBy, grantedAt: x.grantedAt, expiresOn: x.expiresOn, status: x.status, note: x.note, version: 1 };
  },

  async updateExemption(session, campId, exemptionId, input, ifMatch) {
    await delay();
    const w = who(session, campId);
    requireTermManager(w);
    const db = busDb();
    const x = db.exemptions.get(exemptionId);
    if (!x || x.campId !== campId) throw notFound();
    if (ver(ifMatch) !== x.version) throw conflict("stale", "Someone else changed this exemption. Reload first.");
    if (input.expiresOn && input.expiresOn <= todayIn(campId)) throw validation([{ field: "expiresOn", code: "past", message: "Pick a future expiry date." }]);
    Object.assign(x, { amount: input.amount ?? x.amount, reasonCodeId: input.reasonCodeId ?? x.reasonCodeId, expiresOn: input.expiresOn ?? x.expiresOn, note: input.note ?? x.note, version: x.version + 1 });
    db.stamp += 1;
    auditRules(campId, w.person.name, `Edited the exemption for House ${x.houseNumber}`, input.note, "exemptions");
    return { id: x.id, household: { id: x.householdId, houseNumber: x.houseNumber }, type: x.type, amount: x.amount, reasonCode: { id: x.reasonCodeId, name: db.reasonCodes.get(x.reasonCodeId)?.name ?? "Reason" }, grantedBy: x.grantedBy, grantedAt: x.grantedAt, expiresOn: x.expiresOn, status: x.status, note: x.note, version: x.version };
  },

  async revokeExemption(session, campId, exemptionId, reason) {
    await delay();
    const w = who(session, campId);
    requireTermManager(w);
    const db = busDb();
    const x = db.exemptions.get(exemptionId);
    if (!x || x.campId !== campId) throw notFound();
    if (x.status !== "active") throw conflict("not_active", "Only an active exemption can be revoked.");
    if (!reason.trim()) throw validation([{ field: "reason", code: "required", message: "Give a reason." }]);
    x.status = "revoked";
    x.revokeReason = reason.trim();
    x.version += 1;
    db.stamp += 1;
    auditRules(campId, w.person.name, `Revoked the exemption for House ${x.houseNumber}`, reason, "exemptions");
    return { id: x.id, household: { id: x.householdId, houseNumber: x.houseNumber }, type: x.type, amount: x.amount, reasonCode: { id: x.reasonCodeId, name: db.reasonCodes.get(x.reasonCodeId)?.name ?? "Reason" }, grantedBy: x.grantedBy, grantedAt: x.grantedAt, expiresOn: x.expiresOn, status: x.status, note: x.note, revokeReason: x.revokeReason, version: x.version };
  },

  async reasonCodes(session, campId) {
    await delay();
    requireCoordinator(who(session, campId));
    return { items: [...busDb().reasonCodes.values()].filter((c) => c.campId === campId).map(({ campId: _c, ...c }) => (void _c, c)) };
  },

  async saveReasonCode(session, campId, input, codeId, ifMatch) {
    await delay();
    const w = who(session, campId);
    requireTermManager(w);
    const db = busDb();
    if (!input.name.trim()) throw validation([{ field: "name", code: "required", message: "Name the reason code." }]);
    if (!input.appliesTo.length) throw validation([{ field: "appliesTo", code: "required", message: "Pick where it applies." }]);
    if (codeId) {
      const c = db.reasonCodes.get(codeId);
      if (!c || c.campId !== campId) throw notFound();
      if (ver(ifMatch) !== c.version) throw conflict("stale", "Someone else changed this code. Reload first.");
      Object.assign(c, structuredClone(input), { name: input.name.trim(), version: c.version + 1 });
      const { campId: _c, ...rest } = c; void _c;
      return rest;
    }
    const id = nextId("rc");
    const c = { ...structuredClone(input), name: input.name.trim(), id, campId, version: 1 };
    db.reasonCodes.set(id, c);
    const { campId: _c, ...rest } = c; void _c;
    return rest;
  },

  async busAudit(session, campId, subject) {
    await delay();
    requireCoordinator(who(session, campId));
    return { items: busDb().audit.filter((a) => a.campId === campId && (subject === "all" || a.subject === subject)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 50).map(({ campId: _c, ...a }) => (void _c, a)) };
  },

  async routes(session, campId) {
    await delay();
    requireCoordinator(who(session, campId));
    const db = busDb();
    return { items: [...db.routes.values()].filter((r) => r.campId === campId && !r.deleted).map((r) => toRoute(r.id)), supervision: structuredClone(db.supervision.get(campId) ?? []) };
  },

  async saveRoute(session, campId, input, routeId, ifMatch) {
    await delay();
    requireTermManager(who(session, campId));
    const db = busDb();
    if (!input.name.trim()) throw validation([{ field: "name", code: "required", message: "Name the route." }]);
    if (routeId) {
      const r = db.routes.get(routeId);
      if (!r || r.campId !== campId || r.deleted) throw notFound();
      if (ifMatch && ver(ifMatch) !== r.version) throw conflict("stale", "Someone else changed this route. Reload first.");
      Object.assign(r, { name: input.name.trim(), etaEnabled: input.etaEnabled, version: r.version + 1 });
      return toRoute(r.id);
    }
    const id = nextId("route");
    db.routes.set(id, { id, campId, name: input.name.trim(), etaEnabled: input.etaEnabled, stops: [], version: 1 });
    return toRoute(id);
  },

  async deleteRoute(session, campId, routeId) {
    await delay();
    requireTermManager(who(session, campId));
    const db = busDb();
    const r = db.routes.get(routeId);
    if (!r || r.campId !== campId || r.deleted) throw notFound();
    const used = [...db.buses.values()].filter((b) => b.routeId === routeId).map((b) => b.name);
    if (used.length) throw conflict("route_in_use", `${used.join(", ")} ${used.length === 1 ? "uses" : "use"} this route. Move ${used.length === 1 ? "it" : "them"} to another route first.`);
    r.deleted = true;
  },

  async saveStop(session, campId, routeId, input, stopId) {
    await delay();
    requireTermManager(who(session, campId));
    const r = busDb().routes.get(routeId);
    if (!r || r.campId !== campId || r.deleted) throw notFound();
    const errors: { field: string; code: string; message: string }[] = [];
    if (!input.name.trim()) errors.push({ field: "name", code: "required", message: "Name the stop." });
    if (!input.amTime && !input.pmTime) errors.push({ field: "amTime", code: "required", message: "Add a morning or afternoon time." });
    if (errors.length) throw validation(errors);
    if (stopId) {
      const s = r.stops.find((x) => x.id === stopId);
      if (!s) throw notFound();
      Object.assign(s, { name: input.name.trim(), amTime: input.amTime || undefined, pmTime: input.pmTime || undefined, landmark: input.landmark?.trim() || undefined });
    } else r.stops.push({ id: nextId("stop"), name: input.name.trim(), amTime: input.amTime || undefined, pmTime: input.pmTime || undefined, landmark: input.landmark?.trim() || undefined });
    r.version += 1;
    return toRoute(routeId);
  },

  async deleteStop(session, campId, stopId) {
    await delay();
    requireTermManager(who(session, campId));
    const db = busDb();
    const r = [...db.routes.values()].find((x) => x.campId === campId && x.stops.some((s) => s.id === stopId));
    if (!r) throw notFound();
    const riders = db.riders.filter((x) => x.active && (x.amStopId === stopId || x.pmStopId === stopId)).length;
    if (riders) throw conflict("stop_in_use", `${riders} ${riders === 1 ? "rider uses" : "riders use"} this stop. Move them to another stop first.`);
    r.stops = r.stops.filter((s) => s.id !== stopId);
    r.version += 1;
    return toRoute(r.id);
  },

  async reorderStops(session, campId, routeId, stopIds, ifMatch) {
    await delay();
    requireTermManager(who(session, campId));
    const r = busDb().routes.get(routeId);
    if (!r || r.campId !== campId) throw notFound();
    if (ver(ifMatch) !== r.version) throw conflict("stale", "Someone else changed this route. Reload first.", toRoute(routeId));
    if (stopIds.length !== r.stops.length || !stopIds.every((id) => r.stops.some((s) => s.id === id))) throw validation([{ field: "stopIds", code: "mismatch", message: "The stop list changed. Reload first." }]);
    r.stops = stopIds.map((id) => r.stops.find((s) => s.id === id)!);
    r.version += 1;
    return toRoute(routeId);
  },

  async saveSupervision(session, campId, list) {
    await delay();
    requireTermManager(who(session, campId));
    if (list.some((x) => x.underAge < 3 || x.underAge > 18 || x.adults < 1 || x.adults > 4)) throw validation([{ field: "supervision", code: "range", message: "Ages run from 3 to 18 and 1 to 4 adults." }]);
    const db = busDb();
    db.supervision.set(campId, list.map((x) => ({ id: nextId("sup"), underAge: x.underAge, adults: x.adults })));
    return { supervision: structuredClone(db.supervision.get(campId)!) };
  },

  async vehicles(session, campId) {
    await delay();
    requireCoordinator(who(session, campId));
    return { items: [...busDb().vehicles.values()].filter((v) => v.campId === campId).map(({ campId: _c, ...v }) => (void _c, v)) };
  },

  async saveVehicle(session, campId, input, vehicleId, ifMatch) {
    await delay();
    requireTermManager(who(session, campId));
    const db = busDb();
    const errors: { field: string; code: string; message: string }[] = [];
    if (!input.name.trim()) errors.push({ field: "name", code: "required", message: "Name the vehicle." });
    if (input.seats < 4 || input.seats > 80) errors.push({ field: "seats", code: "range", message: "Seats run from 4 to 80." });
    if (errors.length) throw validation(errors);
    if (vehicleId) {
      const v = db.vehicles.get(vehicleId);
      if (!v || v.campId !== campId) throw notFound();
      if (ifMatch && ver(ifMatch) !== v.version) throw conflict("stale", "Someone else changed this vehicle. Reload first.");
      Object.assign(v, { ...input, name: input.name.trim(), version: v.version + 1 });
      db.stamp += 1;
      const { campId: _c, ...rest } = v; void _c;
      return rest;
    }
    const id = nextId("veh");
    const v = { ...input, name: input.name.trim(), id, campId, version: 1 };
    db.vehicles.set(id, v);
    const { campId: _c, ...rest } = v; void _c;
    return rest;
  },

  async termBuses(session, campId, termId) {
    await delay();
    requireCoordinator(who(session, campId));
    termOf(campId, termId);
    return { items: [...busDb().buses.values()].filter((b) => b.termId === termId).map(toTermBus) };
  },

  async saveTermBus(session, campId, termId, input, busId, ifMatch) {
    await delay();
    requireTermManager(who(session, campId));
    const db = busDb();
    termOf(campId, termId);
    const errors: { field: string; code: string; message: string }[] = [];
    if (!input.name.trim()) errors.push({ field: "name", code: "required", message: "Name the bus." });
    if (!db.routes.get(input.routeId)) errors.push({ field: "routeId", code: "required", message: "Choose a route." });
    if (!db.vehicles.get(input.vehicleId)) errors.push({ field: "vehicleId", code: "required", message: "Choose a vehicle." });
    if (errors.length) throw validation(errors);
    const clash = [...db.buses.values()].find((b) => b.termId === termId && b.vehicleId === input.vehicleId && b.id !== busId);
    if (clash) throw conflict("vehicle_in_use", `${db.vehicles.get(input.vehicleId)!.name} already runs as ${clash.name} this term.`);
    if (busId) {
      const b = db.buses.get(busId);
      if (!b || b.campId !== campId) throw notFound();
      if (ifMatch && ver(ifMatch) !== b.version) throw conflict("stale", "Someone else changed this bus. Reload first.");
      Object.assign(b, { name: input.name.trim(), routeId: input.routeId, vehicleId: input.vehicleId, version: b.version + 1 });
      db.stamp += 1;
      return toTermBus(b);
    }
    const id = nextId("bus");
    const b = { id, campId, termId, name: input.name.trim(), routeId: input.routeId, vehicleId: input.vehicleId, depart: { am: "07:05", pm: "14:45" }, version: 1 };
    db.buses.set(id, b);
    db.rosterVersionByBus.set(id, 1);
    db.stamp += 1;
    return toTermBus(b);
  },

  async proposal(session, campId, termId) {
    await delay();
    requireCoordinator(who(session, campId));
    termOf(campId, termId);
    const p = busDb().proposals.get(termId);
    if (!p) return null;
    const { stamp: _s, ...rest } = p; void _s;
    return structuredClone(rest);
  },

  async generateProposal(session, campId, termId) {
    await delay();
    requireTermManager(who(session, campId));
    termOf(campId, termId);
    const db = busDb();
    const p = buildProposal(termId, (db.proposals.get(termId)?.version ?? 0) + 1);
    db.proposals.set(termId, p);
    const { stamp: _s, ...rest } = p; void _s;
    return structuredClone(rest);
  },

  async moveInProposal(session, campId, termId, moves, ifMatch) {
    await delay();
    requireTermManager(who(session, campId));
    termOf(campId, termId);
    const db = busDb();
    const p = db.proposals.get(termId);
    if (!p) throw notFound();
    if (ver(ifMatch) !== p.version) throw conflict("stale", "The proposal changed. Reload it first.");
    for (const m of moves) {
      if (!db.buses.get(m.busId)) throw validation([{ field: "busId", code: "unknown", message: "Choose a bus." }]);
      const placed = p.placements.find((x) => x.enrollmentChildId === m.enrollmentChildId);
      if (placed) placed.busId = m.busId;
      else {
        const u = p.unplaced.find((x) => x.enrollmentChildId === m.enrollmentChildId);
        if (!u) throw notFound();
        p.unplaced = p.unplaced.filter((x) => x !== u);
        p.placements.push({ enrollmentChildId: u.enrollmentChildId, childLabel: u.childLabel, busId: m.busId });
      }
    }
    recount(p, termId);
    p.version += 1;
    const { stamp: _s, ...rest } = p; void _s;
    return structuredClone(rest);
  },

  async confirmProposal(session, campId, termId, ifMatch) {
    await delay();
    const w = who(session, campId);
    requireTermManager(w);
    termOf(campId, termId);
    const db = busDb();
    const p = db.proposals.get(termId);
    if (!p) throw notFound();
    if (ver(ifMatch) !== p.version) throw conflict("stale", "The proposal changed. Reload it first.");
    if (p.stamp !== db.stamp) throw conflict("proposal_stale", "Enrollments or buses changed since this proposal was made. Generate it again.");
    const moved = new Map<string, number>();
    for (const x of p.placements) {
      const r = db.riders.find((y) => y.id === x.enrollmentChildId && y.termId === termId);
      if (r && r.busId !== x.busId) {
        if (r.busId) moved.set(r.busId, (moved.get(r.busId) ?? 0) + 1);
        moved.set(x.busId, (moved.get(x.busId) ?? 0) + 1);
        r.busId = x.busId;
        const enr = db.enrollments.get(r.householdId);
        if (enr?.status === "pending_assignment") enr.status = "enrolled";
      }
    }
    const versions: number[] = [];
    for (const [busId, n] of moved) {
      rosterChange(busId, `Bus assignment confirmed: ${n} ${n === 1 ? "rider" : "riders"} changed`);
      versions.push(db.rosterVersionByBus.get(busId)!);
    }
    auditRules(campId, w.person.name, `Confirmed the bus assignment (${moved.size} buses changed)`, undefined, "assignments");
    db.proposals.delete(termId);
    db.stamp += 1;
    return { confirmedAt: nowIso(), rosterVersions: versions };
  },
};
