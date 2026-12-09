// Shared state and rules for the bus mock: the caller's place in the programme, claim eligibility (business rules
// 22–26), riders per run, and the roster-version + channel post every approved change creates.
import "server-only";
import type { Session } from "../../contract";
import { conflict, forbidden, notFound, problem } from "../../errors";
import { accessIn, defineDomainStore } from "../../mock/core";
import { emit, store } from "../../mock/store";
import { at, buildBusStore, busPersonName, minutesOf, todayIn, weekdayOf, type StoredShift } from "../../mock/seeds/bus";
import { featuresForPlan } from "@/lib/entitlements/plans";
import { can } from "@/lib/permissions/access";
import { formatInZone } from "@/lib/format/date";
import type { ActionState, BusStatusKey, Direction, Shift } from "./types";

export const busDb = defineDomainStore("bus", () => buildBusStore());
export const MIN = 60_000;
export const nowIso = () => new Date().toISOString();
export const nextId = (prefix: string) => `${prefix}_${++busDb().seq}`;
export const personName = busPersonName;

/** Idempotency: a replayed key returns the first result. */
export async function once<T>(key: string | undefined, fn: () => T | Promise<T>): Promise<T> {
  const db = busDb();
  if (key && db.idempotency.has(key)) return db.idempotency.get(key) as T;
  const out = await fn();
  if (key) db.idempotency.set(key, out);
  return out;
}

export function who(session: Session, campId: string) {
  const { person, camp, access } = accessIn(session, campId);
  const features = featuresForPlan(camp.plan) as readonly string[];
  if (!features.includes("bus")) throw problem(423, "plan_locked", "Plus feature", "Bus duty is part of the Plus plan.", { feature: "bus" } as never);
  const db = busDb();
  const m = person.memberships.find((x) => x.campId === campId)!;
  const household = store().households.find((h) => h.id === m.householdId);
  const statusMap: Record<string, BusStatusKey> = { enrolled: "participant", eligible_undecided: "eligible_undecided", declined: "declined", private: "private_transport", not_eligible: "not_eligible" };
  const busStatus: BusStatusKey = household ? statusMap[household.busStatus] ?? "not_eligible" : "not_eligible";
  const guardian = m.roles.includes("guardian");
  const admin = can(access, "admin.access");
  const coordinator = admin || can(access, "bus.coordinate");
  const termManager = admin || can(access, "bus.term.manage");
  const personnelBusIds = access.permissions.filter((p) => p.key === "bus.operate" && p.scope.type === "bus").map((p) => (p.scope as { id: string }).id);
  const term = currentTerm(campId);
  const enrollment = household ? db.enrollments.get(household.id) : undefined;
  const assignedThisTerm = term ? [...db.shifts.values()].some((s) => s.termId === term.id && s.assignments.some((a) => a.userId === person.id)) : false;
  const dutyEligible =
    busStatus === "participant" &&
    (Boolean(enrollment && enrollment.duty.choice === "opt_in" && enrollment.duty.volunteerIds.includes(person.id)) ||
      (enrollment?.duty.choice === "exemption" && guardian) ||
      m.roles.includes("bus_volunteer") ||
      assignedThisTerm);
  return { person, camp, access, features, household, busStatus, guardian, admin, coordinator, termManager, personnelBusIds, term, enrollment, dutyEligible, tz: camp.timeZone };
}
export type Who = ReturnType<typeof who>;

export const notParticipant = () => problem(403, "bus_not_participant", "Not part of bus duty", "Bus duty isn't part of your household's plan this term.");

/** Every programme endpoint: participants, volunteers, personnel and coordinators only. */
export function requireProgramme(w: Who) {
  if (w.coordinator || w.personnelBusIds.length || w.busStatus === "participant" || w.dutyEligible) return;
  throw notParticipant();
}
export function requireCoordinator(w: Who) {
  requireProgramme(w);
  if (!w.coordinator) throw forbidden("The bus coordinator pages are for bus coordinators and camp admins.");
}
export function requireTermManager(w: Who) {
  requireCoordinator(w);
  if (!w.termManager) throw forbidden("Only the Bus Duty Coordinator or a camp admin can change terms, rules, routes and release settings.");
}

export function currentTerm(campId: string) {
  const terms = [...busDb().terms.values()].filter((t) => t.campId === campId);
  return terms.find((t) => t.status === "published") ?? terms[0];
}
export function termOf(campId: string, termId: string) {
  const t = busDb().terms.get(termId);
  if (!t || t.campId !== campId) throw notFound();
  return t;
}
export function busOf(campId: string, busId: string) {
  const b = busDb().buses.get(busId);
  if (!b || b.campId !== campId) throw notFound();
  return b;
}
export function shiftOf(campId: string, shiftId: string) {
  const s = busDb().shifts.get(shiftId);
  if (!s || s.campId !== campId) throw notFound();
  return s;
}
export const routeName = (routeId: string) => busDb().routes.get(routeId)?.name ?? "Route";

export const fmtDate = (date: string, tz: string) => formatInZone(`${date}T12:00:00Z`, "date", "UTC") || formatInZone(date, "date", tz);
export const dirLabel = (d: string) => (d === "am" ? "AM" : d === "pm" ? "PM" : "Other");
export const shiftLabel = (s: StoredShift) => `${busDb().buses.get(s.busId)?.name ?? "Bus"} ${dirLabel(s.direction)}, ${fmtDate(s.date, "UTC")}`;

// ---- Riders per run ---------------------------------------------------------------------------------------------

/** Active riders of a bus on a date and direction, with weekly pattern and date exceptions applied. */
export function ridersFor(busId: string, date: string, direction: Direction) {
  const db = busDb();
  const wd = weekdayOf(date);
  if (!wd) return [];
  return db.riders.filter((r) => {
    if (!r.active || r.busId !== busId) return false;
    const enr = db.enrollments.get(r.householdId);
    const ex = enr?.exceptions.find((e) => e.childId === r.id && e.date === date && (e.direction === direction || e.direction === "both"));
    if (ex) return ex.ride === "riding";
    return (direction === "am" ? r.am : r.pm).includes(wd);
  });
}
export const stopOf = (r: { amStopId?: string; pmStopId?: string }, direction: Direction) => (direction === "am" ? r.amStopId : r.pmStopId) ?? r.amStopId ?? r.pmStopId;

export function blackoutOn(campId: string, date: string) {
  const db = busDb();
  const term = currentTerm(campId);
  return [...db.blackouts.values()].find((b) => b.termId === term?.id && b.date === date)?.reason;
}

// ---- Shift eligibility (business rules 22–26) ------------------------------------------------------------------

const startMs = (s: StoredShift) => Date.parse(at(s.campId, s.date, s.start));
const endMs = (s: StoredShift) => Date.parse(at(s.campId, s.date, s.end));
const overlaps = (a: StoredShift, b: StoredShift) => a.date === b.date && minutesOf(a.start) < minutesOf(b.end) && minutesOf(b.start) < minutesOf(a.end);
const busName = (id: string) => busDb().buses.get(id)?.name ?? "Bus";

export function householdOfUser(userId: string): string | undefined {
  const p = store().people.find((x) => x.id === userId);
  const hh = p?.memberships.find((m) => m.householdId)?.householdId;
  return hh ?? busDb().extraVolunteers.find((v) => v.id === userId)?.householdId;
}
export function houseNumberOf(userId: string): string | undefined {
  const hh = householdOfUser(userId);
  return store().households.find((h) => h.id === hh)?.houseNumber ?? busDb().extraVolunteers.find((v) => v.id === userId)?.houseNumber;
}

export function requiredShifts(householdId: string, termId: string): { required: number; exempt: boolean; adjustments: { label: string; until?: string }[] } {
  const db = busDb();
  const rules = db.rules.get(termId);
  if (!rules) return { required: 0, exempt: false, adjustments: [] };
  const kids = db.riders.filter((r) => r.householdId === householdId && r.termId === termId && r.active).length;
  const cond = kids >= 3 ? "children_3plus" : kids === 2 ? "children_2" : "children_1";
  let required = rules.tiers.find((t) => t.condition === cond)?.shifts ?? rules.requiredShifts;
  const adjustments: { label: string; until?: string }[] = [];
  let exempt = false;
  for (const x of db.exemptions.values()) {
    if (x.householdId !== householdId || x.status !== "active") continue;
    const code = db.reasonCodes.get(x.reasonCodeId)?.name ?? "";
    if (x.type === "full") {
      exempt = true;
      required = 0;
      adjustments.push({ label: `Full exemption, ${code.toLowerCase()}`, until: x.expiresOn });
    } else if (x.type === "reduced" || x.type === "hardship") {
      required = Math.max(0, required - (x.amount ?? rules.reducedAmount));
      adjustments.push({ label: `Reduced quota: ${required} shifts, ${code.toLowerCase()}`, until: x.expiresOn });
    } else if (x.type === "additional") {
      required += x.amount ?? rules.additionalAmount;
      adjustments.push({ label: `${x.amount ?? rules.additionalAmount} additional shifts`, until: x.expiresOn });
    } else adjustments.push({ label: "Early claim window", until: x.expiresOn });
  }
  const enr = db.enrollments.get(householdId);
  if (enr?.duty.choice === "exemption") {
    exempt = enr.dutyStatus === "exemption_approved" || exempt;
    if (exempt) required = 0;
  }
  return { required, exempt, adjustments };
}

function householdGroups(householdId: string | undefined, termId: string) {
  const db = busDb();
  const groups = new Set<string>(["all"]);
  if (!householdId) return groups;
  const tiers: Record<string, string> = { hh_214: "tier_1", hh_118: "tier_2", hh_221: "tier_2", hh_156: "tier_1" };
  groups.add(tiers[householdId] ?? "tier_2");
  if ([...db.exemptions.values()].some((x) => x.householdId === householdId && x.type === "early_window" && x.status === "active")) groups.add("early");
  const claimed = [...db.shifts.values()].filter((s) => s.termId === termId && s.assignments.some((a) => householdOfUser(a.userId) === householdId)).length;
  if (claimed < requiredShifts(householdId, termId).required) groups.add("below_quota");
  return groups;
}

const tierLabel: Record<string, string> = { tier_1: "Tier 1", tier_2: "Tier 2", early: "the early window", below_quota: "households below quota", all: "everyone" };
const when = (isoStr: string, tz: string) => `${formatInZone(isoStr, "date", tz)}, ${formatInZone(isoStr, "time", tz)}`;

/** Release-window state for a household now. */
export function windowFor(householdId: string | undefined, termId: string, tz: string) {
  const db = busDb();
  const rel = db.release.get(termId);
  if (!rel) return { mode: "fcfs" as const, state: "open" as const };
  if (rel.mode === "fcfs") return { mode: rel.mode, state: "open" as const };
  if (rel.mode === "coordinator") return { mode: rel.mode, state: "coordinator" as const };
  if (rel.mode === "assigned") return { mode: rel.mode, state: "assigned" as const };
  const groups = householdGroups(householdId, termId);
  const now = Date.now();
  const mine = rel.windows.filter((w) => groups.has(w.group)).sort((a, b) => a.opensAt.localeCompare(b.opensAt));
  const open = mine.find((w) => Date.parse(w.opensAt) <= now && Date.parse(w.closesAt) >= now && w.state !== "closed");
  if (open) return { mode: rel.mode, state: "open" as const, window: open, tier: tierLabel[open.group] };
  const next = mine.find((w) => Date.parse(w.opensAt) > now);
  if (next) return { mode: rel.mode, state: "not_open" as const, window: next, tier: tierLabel[next.group], copy: next.group.startsWith("tier") ? `This window is for ${tierLabel[rel.windows.find((w) => Date.parse(w.opensAt) <= now && Date.parse(w.closesAt) >= now)?.group ?? "all"]}. Yours opens ${when(next.opensAt, tz)}.` : `Claiming opens ${when(next.opensAt, tz)}.` };
  const last = mine.at(-1);
  return { mode: rel.mode, state: "closed" as const, window: last, copy: last ? `Your claiming window closed on ${formatInZone(last.closesAt, "date", tz)}. Ask your bus coordinator to assign you.` : "There's no claiming window for your household. Ask your bus coordinator to assign you." };
}

/** Claim checks in the server's order. `skip` leaves out window and quota (coordinator assignment, swap replacement). */
export function claimState(shift: StoredShift, userId: string, opts: { dutyEligible: boolean; skip?: ("window" | "quota")[]; tz: string }): ActionState {
  const db = busDb();
  const term = db.terms.get(shift.termId)!;
  const block = (code: string, reason: string): ActionState => ({ allowed: false, code, reason });
  if (!opts.dutyEligible) return block("not_duty_eligible", "Only volunteers enrolled in bus duty this term can claim shifts.");
  if (term.status !== "published") return block("term_not_published", "Shifts open after the term is published.");
  if (Date.now() >= startMs(shift)) return block("shift_started", "This shift has already started.");
  if (shift.blockedReason) return block("blocked_date", `No buses run on ${fmtDate(shift.date, opts.tz)}: ${shift.blockedReason.replace(/^School holiday: /, "")}.`);
  const hh = householdOfUser(userId);
  if (!opts.skip?.includes("window")) {
    const w = windowFor(hh, shift.termId, opts.tz);
    if (w.state === "coordinator") return block("coordinator_assigned", "Your coordinator assigns shifts this term. You'll be told when you're assigned.");
    if (w.state === "assigned") return block("assigned_slots_only", "This shift is assigned to another household. Pick from your assigned slots.");
    if (w.state === "not_open") return block(w.copy?.startsWith("This window") ? "tier_not_eligible" : "window_not_open", w.copy!);
    if (w.state === "closed") return block("window_closed", w.copy!);
  }
  if (shift.assignments.length >= shift.staffing) return block("shift_full", `This shift has its ${shift.staffing} volunteers. Pick another shift.`);
  const mine = [...db.shifts.values()].filter((s) => s.id !== shift.id && !s.cancelled && s.assignments.some((a) => a.userId === userId));
  const clash = mine.find((s) => overlaps(s, shift));
  if (clash) return block("overlap", `You already have a shift at this time: ${busName(clash.busId)}, ${dirLabel(clash.direction)}.`);
  const rel = db.release.get(shift.termId);
  if (hh && rel?.conflictRules.blockTwoBuses) {
    const other = [...db.shifts.values()].find((s) => s.id !== shift.id && s.busId !== shift.busId && overlaps(s, shift) && s.assignments.some((a) => a.userId !== userId && householdOfUser(a.userId) === hh));
    if (other) return block("bus_conflict", `Your household already covers ${busName(other.busId)} at this time.`);
  }
  if (!opts.skip?.includes("quota")) {
    const w = windowFor(hh, shift.termId, opts.tz);
    if (w.state === "open" && "window" in w && w.window?.maxClaims) {
      const since = Date.parse(w.window.opensAt);
      const n = mine.filter((s) => s.assignments.some((a) => a.userId === userId && Date.parse(a.claimedAt) >= since)).length;
      if (n >= w.window.maxClaims)
        return block("quota_cap", `You've claimed the ${w.window.maxClaims} shifts allowed in this window. More open on ${formatInZone(rel?.windows.find((x) => Date.parse(x.opensAt) > Date.now())?.opensAt ?? w.window.closesAt, "date", opts.tz)}.`);
    }
  }
  return { allowed: true };
}

export function releaseState(shift: StoredShift): ActionState {
  const db = busDb();
  const rules = db.rules.get(shift.termId);
  if (Date.now() >= startMs(shift)) return { allowed: false, code: "shift_started", reason: "This shift has already started." };
  if ([...db.swaps.values()].some((s) => s.shiftId === shift.id && (s.state === "awaiting_replacement" || s.state === "awaiting_coordinator")))
    return { allowed: false, code: "swap_pending", reason: "A swap for this shift is waiting for approval." };
  const deadline = rules?.replacementDeadlineHours ?? 48;
  const inside = startMs(shift) - Date.now() < deadline * 3_600_000;
  const short = shift.assignments.length - 1 < (rules?.minStaffing ?? 1);
  if (inside && short && startMs(shift) - Date.now() < 12 * 3_600_000)
    return { allowed: false, code: "replacement_deadline_passed", reason: `The release deadline was ${deadline} hours before the shift. Request a swap or contact your coordinator.` };
  if (inside && short) return { allowed: false, code: "below_minimum", reason: "Releasing now would leave this shift short. Request a swap instead." };
  return { allowed: true };
}

export function swapState(shift: StoredShift): ActionState {
  if (Date.now() >= startMs(shift)) return { allowed: false, code: "shift_started", reason: "This shift has already started." };
  if ([...busDb().swaps.values()].some((s) => s.shiftId === shift.id && (s.state === "awaiting_replacement" || s.state === "awaiting_coordinator")))
    return { allowed: false, code: "swap_pending", reason: "A swap for this shift is waiting for approval." };
  return { allowed: true };
}

export function toShift(s: StoredShift, w: Who): Shift {
  const db = busDb();
  const bus = db.buses.get(s.busId)!;
  const mine = s.assignments.some((a) => a.userId === w.person.id);
  const swapPending = [...db.swaps.values()].some((x) => x.shiftId === s.id && (x.state === "awaiting_replacement" || x.state === "awaiting_coordinator"));
  const myActions: Shift["myActions"] = {};
  if (mine) {
    myActions.release = releaseState(s);
    myActions.swap = swapState(s);
  } else if (w.dutyEligible) myActions.claim = claimState(s, w.person.id, { dutyEligible: true, tz: w.tz });
  return {
    id: s.id,
    termId: s.termId,
    busId: s.busId,
    busName: bus.name,
    routeName: routeName(bus.routeId),
    date: s.date,
    direction: s.direction,
    templateName: s.templateName,
    start: s.start,
    end: s.end,
    timeZone: w.tz,
    staffing: { required: s.staffing, filled: s.assignments.length },
    volunteers: s.assignments.map((a) => ({ userId: a.userId, name: personName(a.userId), assignmentId: a.id })),
    status: s.cancelled ? "cancelled" : s.blockedReason ? "blocked" : s.assignments.length >= s.staffing ? "full" : "open",
    blockedReason: s.blockedReason,
    swapPending,
    mine,
    myActions,
    version: s.version,
  };
}

// ---- Roster versions and channel posts --------------------------------------------------------------------------

/** Every approved change: new roster version for the bus and an automatic channel post (counts only, no names). */
export function rosterChange(busId: string, summary: string) {
  const db = busDb();
  const bus = db.buses.get(busId);
  if (!bus) return;
  const version = (db.rosterVersionByBus.get(busId) ?? 1) + 1;
  db.rosterVersionByBus.set(busId, version);
  for (const m of db.manifests.values())
    if (m.busId === busId && m.date >= todayIn(bus.campId) && !m.closedAt) {
      m.lastChange = { from: m.rosterVersion, to: version, at: nowIso(), added: [], removed: [], changed: [summary], summary };
      m.rosterVersion = version;
    }
  db.posts.push({ id: nextId("cp"), campId: bus.campId, busId, kind: "roster_change", version, summary, urgent: false, attachments: [], createdAt: nowIso() });
  db.stamp += 1;
  emit(bus.campId, { topic: `bus:${busId}:channel`, type: "bus.channel.post", occurredAt: nowIso(), data: { busId, version } });
  emit(bus.campId, { topic: `bus:${busId}:roster`, type: "bus.roster.version", occurredAt: nowIso(), data: { busId, version } });
}

/** Keeps the core store's legacy shifts (Home Today strip, Calendar) in step with the bus domain. */
export function syncLegacy(s: StoredShift) {
  const legacy = store().shifts.find((l) => l.busId === s.busId && l.direction === s.direction && todayPlus(s.campId, l.dayOffset) === s.date);
  if (legacy) legacy.volunteerIds = s.assignments.map((a) => a.userId);
}
const todayPlus = (campId: string, offset: number) => {
  const d = new Date(`${todayIn(campId)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

export const staleCheck = (stamp: number, code: string, detail: string) => {
  if (stamp !== busDb().stamp) throw conflict(code, detail);
};
export { startMs, endMs };

/** Camp-level bus programme settings. Location-based ETA defaults to on; routes and volunteer consent still apply. */
export const busSettingsDb = defineDomainStore("bus-settings", () => ({ locationEta: new Map<string, boolean>(), version: new Map<string, number>(), ticking: new Set<string>() }));
export const campEtaOn = (campId: string) => busSettingsDb().locationEta.get(campId) ?? true;
