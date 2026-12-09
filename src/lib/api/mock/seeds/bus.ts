// Bus duty store builder: turns the plain records in src/demo-data/bus.ts into dated, mutable records relative to
// "now" in each camp's time zone. The domain mock (src/lib/api/domains/bus/mock.ts) reads and writes this state.

import "server-only";
import {
  busApprovals,
  busAuditSeed,
  busBlackouts,
  busCancelledRuns,
  busChangeRequests,
  busChannelPosts,
  busDiscrepancies,
  busEnrollments,
  busEtaConsents,
  busEtaSharing,
  busExemptions,
  busExtraVolunteers,
  busHolidays,
  busLivePosts,
  busManifestStatuses,
  busReasonCodes,
  busReleaseSeed,
  busRideHistory,
  busRiders,
  busRosterBumps,
  busRosterVersionByBus,
  busRosterVersions,
  busRotation,
  busRouteSeed,
  busRuleSeed,
  busSchools,
  busShiftOverrides,
  busShiftTemplates,
  busStatusTemplates,
  busSupervision,
  busSwaps,
  busTermBuses,
  busTerms,
  busVehicles,
  busNoticesSent,
} from "@/demo-data/bus";
import { camps, households, people } from "@/demo-data/people";
import { profiles } from "@/demo-data/directory";
import type {
  ApprovalType,
  BusAudit,
  BusNotice,
  DateException,
  Direction,
  Discrepancy,
  DutyChoice,
  EmergencyContact,
  LiveStatusType,
  ReasonCode,
  ReleaseMode,
  ReleaseWindow,
  RideHistoryEntry,
  Rules,
  ShiftAudit,
  ShiftDirection,
  ShiftIssue,
  StatusTemplate,
  SupervisionRule,
  Weekday,
} from "@/lib/api/domains/bus/types";
import { addDaysToLocalDate, localDateInZone, zonedToUtc } from "@/lib/format/date";
import { hash } from "../demo-utils";

const MIN = 60_000;
const DAY = 86_400_000;
const WD: (Weekday | null)[] = [null, "mon", "tue", "wed", "thu", "fri", null];

export const weekdayOf = (date: string): Weekday | null => WD[new Date(`${date}T12:00:00Z`).getUTCDay()] ?? null;
export const tzOf = (campId: string) => camps.find((c) => c.id === campId)?.timeZone ?? "Asia/Dubai";
export const todayIn = (campId: string, now = Date.now()) => localDateInZone(new Date(now), tzOf(campId));
export const at = (campId: string, date: string, time: string) => zonedToUtc(date, time, tzOf(campId));
export const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** The first school day (Mon–Fri) on or after the date. */
function schoolDayFrom(date: string): string {
  let d = date;
  while (!weekdayOf(d)) d = addDaysToLocalDate(d, 1);
  return d;
}

// ---- Stored shapes ------------------------------------------------------------------------------------------------

export type StoredTerm = {
  id: string;
  campId: string;
  name: string;
  status: "draft" | "published" | "closed";
  startDate: string;
  endDate: string;
  window: { opensOn: string; closesOn: string; closesAt: string };
  lateUntil?: string;
  grades: string[];
  schools: string[];
  amCutoff: { dayOffset: -1 | 0; time: string };
  pmCutoff: { dayOffset: -1 | 0; time: string };
  afterCutoffPolicy: "block" | "late_notice";
  timeZone: string;
  termsSlug: string;
  version: number;
};

export type StoredStop = { id: string; name: string; amTime?: string; pmTime?: string; landmark?: string };
export type StoredRoute = {
  id: string;
  campId: string;
  name: string;
  etaEnabled: boolean;
  stops: StoredStop[];
  version: number;
  deleted?: boolean;
};
export type StoredVehicle = {
  id: string;
  campId: string;
  name: string;
  plate?: string;
  seats: number;
  accessible: boolean;
  active: boolean;
  version: number;
};
export type StoredBus = {
  id: string;
  campId: string;
  termId: string;
  name: string;
  routeId: string;
  vehicleId: string;
  depart: { am: string; pm: string };
  version: number;
};

/** One child riding: a login household's child or a seed rider from another household. */
export type StoredRider = {
  id: string;
  campId: string;
  termId: string;
  householdId: string;
  houseNumber: string;
  childId?: string;
  firstName: string;
  childLabel: string;
  age: number;
  grade: string;
  schoolId: string;
  busId?: string;
  am: Weekday[];
  pm: Weekday[];
  amStopId?: string;
  pmStopId?: string;
  active: boolean;
};

export type StoredEnrollment = {
  householdId: string;
  campId: string;
  termId: string;
  status: "enrolled" | "pending_assignment" | "late_pending";
  exceptions: DateException[];
  contacts: EmergencyContact[];
  duty: DutyChoice;
  dutyStatus: "opted_in" | "exemption_approved" | "exemption_pending";
  submittedAt: string;
  version: number;
};

export type StoredDraft = {
  householdId: string;
  draft: import("@/lib/api/domains/bus/types").EnrollmentDraft;
  version: number;
  updatedBy: string;
};

export type StoredAttendance = {
  status: "riding" | "not_riding";
  reasonLabel?: string;
  note?: string;
  late: boolean;
  version: number;
  history: RideHistoryEntry[];
};

export type StoredAssignment = {
  id: string;
  userId: string;
  claimedAt: string;
  checkedInAt?: string;
  completedAt?: string;
  missed?: boolean;
};
export type StoredShift = {
  id: string;
  campId: string;
  termId: string;
  busId: string;
  date: string;
  direction: ShiftDirection;
  templateName: string;
  start: string;
  end: string;
  staffing: number;
  assignments: StoredAssignment[];
  blockedReason?: string;
  cancelled?: boolean;
  credit: { status: "none" | "pending" | "verified" | "declined"; reason?: string; by?: string };
  issues: ShiftIssue[];
  history: ShiftAudit[];
  version: number;
};

export type StoredSwap = {
  id: string;
  campId: string;
  shiftId: string;
  requesterId: string;
  replacementId: string;
  exchangeShiftId?: string;
  note?: string;
  state: "awaiting_replacement" | "awaiting_coordinator" | "approved" | "declined" | "denied" | "cancelled";
  createdAt: string;
  version: number;
};

export type StoredEntryState = {
  status: "boarded" | "absent" | "dropped_off" | "not_riding" | "expected";
  at: string;
  by: string;
  reason?: string;
  version: number;
  history: { id: string; actor: string; action: string; at: string; reason?: string }[];
};
export type StoredManifest = {
  key: string;
  campId: string;
  busId: string;
  date: string;
  direction: Direction;
  rosterVersion: number;
  generatedAt: string;
  states: Map<string, StoredEntryState>;
  closedAt?: string;
  cancelled?: { at: string; by: string; reason: string };
  bump?: { to: number; summary: string; added: string[]; removed: string[]; changed: string[] };
  lastChange?: { from: number; to: number; at: string; added: string[]; removed: string[]; changed: string[]; summary: string };
};

export type StoredDiscrepancy = Discrepancy & { campId: string };
export type StoredLive = {
  id: string;
  campId: string;
  busId: string;
  date: string;
  direction: Direction;
  type: LiveStatusType;
  message: string;
  delayMinutes?: number;
  routeChange?: string;
  actorId: string;
  actorName: string;
  postedAt: string;
  corrected?: { at: string; by: string; original: string };
  retracted?: { at: string; by: string; reason: string };
  version: number;
};
export type StoredPost = {
  id: string;
  campId: string;
  busId: string;
  kind: "roster_change" | "announcement";
  version?: number;
  summary?: string;
  body?: string;
  urgent: boolean;
  authorId?: string;
  attachments: { id: string; name: string; url: string; contentType: string }[];
  createdAt: string;
  deleted?: boolean;
};
export type StoredExemption = {
  id: string;
  campId: string;
  householdId: string;
  houseNumber: string;
  type: "full" | "reduced" | "additional" | "hardship" | "early_window";
  amount?: number;
  reasonCodeId: string;
  grantedBy: string;
  grantedAt: string;
  expiresOn: string;
  status: "active" | "expired" | "revoked";
  note?: string;
  revokeReason?: string;
  version: number;
};
export type StoredRelease = {
  termId: string;
  mode: ReleaseMode;
  windows: ReleaseWindow[];
  conflictRules: { blockOverlap: true; blockTwoBuses: boolean; blockBlackouts: true; maxPerWeek?: number; minHoursBetween: number };
  version: number;
};
export type StoredTemplate = {
  id: string;
  termId: string;
  name: string;
  direction: ShiftDirection;
  start: string;
  end: string;
  timeZone: string;
  staffing: number;
  version: number;
};
export type StoredApproval = {
  id: string;
  campId: string;
  type: ApprovalType;
  requesterId?: string;
  requesterName: string;
  houseNumber: string;
  summary: string;
  submittedAt: string;
  state: "pending" | "awaiting_replacement" | "approved" | "denied";
  swapId?: string;
  shiftId?: string;
  changeRequestId?: string;
  overCapacity?: boolean;
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
  history: { id: string; actor: string; action: string; at: string }[];
  version: number;
};
export type StoredChangeRequest = {
  id: string;
  campId: string;
  householdId: string;
  type: "rides" | "stop" | "add_child" | "remove_child" | "bus" | "leave";
  childId?: string;
  summary: string;
  details: Record<string, unknown>;
  effectiveDate: string;
  reason: string;
  status: "pending" | "approved" | "denied" | "withdrawn";
  decisionReason?: string;
  submittedAt: string;
  submittedBy: string;
};

// ---- Builder ----------------------------------------------------------------------------------------------------------

const personName = (id: string) =>
  people.find((p) => p.id === id)?.name ?? busExtraVolunteers.find((v) => v.id === id)?.name ?? "Volunteer";

export function buildBusStore(now = Date.now()) {
  const iso = (ms: number) => new Date(ms).toISOString();
  const dayFor = (campId: string, offset: number) => addDaysToLocalDate(todayIn(campId, now), offset);

  const terms = new Map<string, StoredTerm>();
  for (const t of busTerms) {
    const d = (o: number) => dayFor(t.campId, o);
    terms.set(t.id, {
      id: t.id,
      campId: t.campId,
      name: t.name,
      status: t.status,
      startDate: d(t.startOffset),
      endDate: d(t.endOffset),
      window: { opensOn: d(t.windowOpensOffset), closesOn: d(t.windowClosesOffset), closesAt: t.windowClosesAt },
      lateUntil: t.lateUntilOffset === undefined ? undefined : d(t.lateUntilOffset),
      grades: [...t.grades],
      schools: [...t.schools],
      amCutoff: { ...t.amCutoff },
      pmCutoff: { ...t.pmCutoff },
      afterCutoffPolicy: t.afterCutoffPolicy,
      timeZone: tzOf(t.campId),
      termsSlug: t.termsSlug,
      version: 3,
    });
  }

  const routes = new Map<string, StoredRoute>(busRouteSeed.map((r) => [r.id, { ...r, stops: r.stops.map((s) => ({ ...s })), version: 2 }]));
  const vehicles = new Map<string, StoredVehicle>(busVehicles.map((v) => [v.id, { ...v, version: 1 }]));
  const busesById = new Map<string, StoredBus>(busTermBuses.map((b) => [b.id, { ...b, depart: { ...b.depart }, version: 1 }]));
  const supervision = new Map<string, SupervisionRule[]>();
  for (const s of busSupervision)
    supervision.set(s.campId, [...(supervision.get(s.campId) ?? []), { id: s.id, underAge: s.underAge, adults: s.adults }]);

  // Riders: login households' children plus the seed riders.
  const riders: StoredRider[] = [];
  const enrollments = new Map<string, StoredEnrollment>();
  for (const e of busEnrollments) {
    const hh = households.find((h) => h.id === e.householdId)!;
    for (const c of e.children) {
      const child = hh.children.find((x) => x.id === c.childId)!;
      riders.push({
        id: c.childId,
        campId: e.campId,
        termId: e.termId,
        householdId: hh.id,
        houseNumber: hh.houseNumber,
        childId: c.childId,
        firstName: child.firstName,
        childLabel: `${child.firstName} ${child.lastName.charAt(0)}.`,
        age: child.age,
        grade: c.grade,
        schoolId: c.schoolId,
        busId: c.busId,
        am: [...c.am],
        pm: [...c.pm],
        amStopId: c.amStopId,
        pmStopId: c.pmStopId,
        active: true,
      });
    }
    const contactOf = (personId: string, relationship: string): EmergencyContact => ({
      name: personName(personId),
      relationship,
      phone: profiles[personId]?.phone ?? "",
    });
    enrollments.set(e.householdId, {
      householdId: e.householdId,
      campId: e.campId,
      termId: e.termId,
      status: e.status,
      exceptions: [],
      contacts: e.contacts.map((c) => contactOf(c.personId, c.relationship)),
      duty:
        e.duty.choice === "opt_in"
          ? { choice: "opt_in", volunteerIds: [...e.duty.volunteerIds] }
          : { choice: "exemption", reasonCodeId: e.duty.reasonCodeId, note: e.duty.note, documentUploadIds: [] },
      dutyStatus: e.duty.choice === "opt_in" ? "opted_in" : e.duty.status === "approved" ? "exemption_approved" : "exemption_pending",
      submittedAt: iso(now - e.submittedDaysAgo * DAY),
      version: 2,
    });
  }
  for (const r of busRiders) {
    const term = [...terms.values()].find((t) => t.campId === r.campId && t.status === "published")!;
    riders.push({
      id: r.id,
      campId: r.campId,
      termId: term.id,
      householdId: r.householdId,
      houseNumber: r.houseNumber,
      firstName: r.childLabel.split(" ")[0]!,
      childLabel: r.childLabel,
      age: r.age,
      grade: r.grade,
      schoolId: r.schoolId,
      busId: r.busId,
      am: [...r.am],
      pm: [...r.pm],
      amStopId: r.am.length ? r.stopId : undefined,
      pmStopId: r.pm.length ? r.stopId : undefined,
      active: true,
    });
  }

  // Holidays and blackouts snap to school days.
  const holidays = busHolidays.map((h) => ({ campId: h.campId, date: schoolDayFrom(dayFor(h.campId, h.dayOffset)), name: h.name }));
  const blackouts = new Map(
    busBlackouts.map((b) => {
      const campId = terms.get(b.termId)!.campId;
      return [b.id, { id: b.id, termId: b.termId, date: schoolDayFrom(dayFor(campId, b.dayOffset)), reason: b.reason }];
    }),
  );

  const templates = new Map<string, StoredTemplate>(
    busShiftTemplates.map((t) => [t.id, { ...t, timeZone: tzOf(terms.get(t.termId)!.campId), version: 1 }]),
  );

  // Shifts: every school day from two weeks ago to five weeks ahead, AM and PM per bus.
  const shifts = new Map<string, StoredShift>();
  let aid = 0;
  const assign = (userId: string, claimedAt: string): StoredAssignment => ({ id: `as_${++aid}`, userId, claimedAt });
  for (const bus of busesById.values()) {
    const term = terms.get(bus.termId)!;
    if (term.status !== "published") continue;
    const pool = busRotation[bus.campId] ?? [];
    const busIndex = [...busesById.values()].filter((b) => b.campId === bus.campId).indexOf(bus);
    for (let offset = -14; offset <= 35; offset++) {
      const date = dayFor(bus.campId, offset);
      if (!weekdayOf(date) || date < term.startDate || date > term.endDate) continue;
      for (const direction of ["am", "pm"] as const) {
        const tpl = [...templates.values()].find((t) => t.termId === term.id && t.direction === direction)!;
        const id = `sh_${bus.id}_${date}_${direction}`;
        const blocked = [...blackouts.values()].find((b) => b.termId === term.id && b.date === date);
        const ov = busShiftOverrides.find((o) => o.busId === bus.id && o.direction === direction && o.dayOffset === offset);
        const startAt = Date.parse(at(bus.campId, date, tpl.start));
        let volunteerIds: string[];
        if (ov) volunteerIds = ov.volunteerIds;
        else if (blocked) volunteerIds = [];
        else {
          const h = hash(id);
          const fill = offset < 0 ? tpl.staffing : offset > 14 ? h % 2 : h % 3 === 0 ? 1 : tpl.staffing;
          const base = (offset + 20) * 2 + (direction === "am" ? 0 : 1) + busIndex * 3;
          volunteerIds = Array.from({ length: Math.min(fill, pool.length) }, (_, i) => pool[(base + i * 5) % pool.length]!);
          volunteerIds = [...new Set(volunteerIds)];
        }
        const assignments = volunteerIds.map((u) => {
          const inWindow = ov && "claimedInWindow" in ov && (ov.claimedInWindow as string[] | undefined)?.includes(u);
          const a = assign(u, iso(inWindow ? now - 2 * DAY : now - 40 * DAY));
          const completed = ov && "completed" in ov ? (ov.completed as string[]).includes(u) : offset < 0;
          const missed = ov && "missed" in ov ? (ov.missed as string[]).includes(u) : false;
          if (offset < 0 && completed) {
            a.checkedInAt = iso(startAt - 15 * MIN);
            a.completedAt = iso(startAt + 70 * MIN);
          }
          if (missed) a.missed = true;
          if (offset === 0 && ov && "checkedIn" in ov && (ov.checkedIn as string[]).includes(u) && now >= startAt - 20 * MIN)
            a.checkedInAt = iso(startAt - 20 * MIN);
          return a;
        });
        const pendingCredit = ov && "creditPending" in ov && ov.creditPending;
        shifts.set(id, {
          id,
          campId: bus.campId,
          termId: term.id,
          busId: bus.id,
          date,
          direction,
          templateName: tpl.name,
          start: tpl.start,
          end: tpl.end,
          staffing: tpl.staffing,
          assignments,
          blockedReason: blocked?.reason,
          credit:
            offset < 0 && assignments.some((a) => a.completedAt)
              ? pendingCredit
                ? { status: "pending" }
                : { status: "verified", by: "Automatic: on time with the manifest closed" }
              : { status: "none" },
          issues:
            id === `sh_bus_2_${dayFor("camp_alder", -1)}_pm`
              ? [
                  {
                    id: "is_1",
                    category: "Behaviour",
                    urgency: "normal",
                    description: "Two older riders kept standing while the bus was moving. Spoke to them at drop-off.",
                    reporter: "Grace Okafor",
                    at: iso(startAt + 25 * MIN),
                    status: "resolved",
                  },
                  {
                    id: "is_2",
                    category: "Vehicle",
                    urgency: "urgent",
                    description: "Rear door seal is loose and rattles at speed.",
                    reporter: "Wei Chen",
                    at: iso(startAt + 40 * MIN),
                    status: "open",
                  },
                ]
              : [],
          history: assignments.map((a) => ({
            id: `h_${a.id}`,
            actor: personName(a.userId),
            action: a.claimedAt > iso(now - 30 * DAY) ? "Claimed the shift" : "Assigned by the roster",
            at: a.claimedAt,
          })),
          version: 1,
        });
      }
    }
  }
  // History extras for the checked-in and completed seeds.
  for (const sh of shifts.values())
    for (const a of sh.assignments) {
      if (a.checkedInAt) sh.history.push({ id: `hc_${a.id}`, actor: personName(a.userId), action: "Checked in", at: a.checkedInAt });
      if (a.completedAt)
        sh.history.push({ id: `hd_${a.id}`, actor: personName(a.userId), action: "Completed the shift", at: a.completedAt });
      if (a.missed)
        sh.history.push({
          id: `hm_${a.id}`,
          actor: "System",
          action: `${personName(a.userId)} missed the shift (no check-in)`,
          at: iso(Date.parse(at(sh.campId, sh.date, sh.end)) + 5 * MIN),
        });
    }

  // Seed offsets are relative to today, so they can land on a weekend, holiday or outside the term.
  // Snap forward to the next day that has a shift (within a week) instead of assuming one exists.
  const shiftAt = (busId: string, direction: Direction, offset: number) => {
    const campId = busesById.get(busId)!.campId;
    for (let o = offset; o < offset + 7; o++) {
      const sh = shifts.get(`sh_${busId}_${dayFor(campId, o)}_${direction}`);
      if (sh) return sh;
    }
    return undefined;
  };

  const swaps = new Map<string, StoredSwap>();
  for (const s of busSwaps) {
    const sh = shiftAt(s.busId, s.direction, s.dayOffset);
    if (!sh) continue;
    swaps.set(s.id, {
      id: s.id,
      campId: s.campId,
      shiftId: sh.id,
      requesterId: s.requesterId,
      replacementId: s.replacementId,
      note: s.note,
      state: s.state,
      createdAt: iso(now - s.createdDaysAgo * DAY),
      version: 1,
    });
    sh.history.push({
      id: `hs_${s.id}`,
      actor: personName(s.requesterId),
      action: `Asked ${personName(s.replacementId)} to swap`,
      at: iso(now - s.createdDaysAgo * DAY),
    });
    if (s.state === "awaiting_coordinator")
      sh.history.push({
        id: `hsa_${s.id}`,
        actor: personName(s.replacementId),
        action: "Accepted the swap; waiting for the coordinator",
        at: iso(now - s.createdDaysAgo * DAY + 3 * 3_600_000),
      });
  }

  // Attendance (guardian Not riding) and ride history.
  const attendance = new Map<string, StoredAttendance>();
  const rideKey = (riderId: string, date: string, direction: Direction) => `${riderId}:${date}:${direction}`;
  for (const m of busManifestStatuses.filter((x) => x.status === "not_riding")) {
    const campId = busesById.get(m.busId)!.campId;
    const date = dayFor(campId, m.dayOffset);
    attendance.set(rideKey(m.riderId, date, m.direction), {
      status: "not_riding",
      reasonLabel: m.reason,
      late: false,
      version: 2,
      history: [],
    });
  }
  for (const h of busRideHistory) {
    const rider = riders.find((r) => r.id === h.childId)!;
    const date = dayFor(rider.campId, h.dayOffset);
    const key = rideKey(h.childId, date, h.direction);
    const cur = attendance.get(key) ?? { status: "riding" as const, late: false, version: 1, history: [] };
    cur.history.push({
      id: `rh_${cur.history.length + 1}_${hash(key)}`,
      status: h.status,
      reasonLabel: "reason" in h ? h.reason : undefined,
      note: "note" in h ? h.note : undefined,
      late: Boolean("late" in h && h.late),
      actor: h.actor,
      at: iso(now - h.minutesAgo * MIN),
    });
    if (h.status === "not_riding")
      Object.assign(cur, {
        status: "not_riding",
        reasonLabel: "reason" in h ? h.reason : undefined,
        note: "note" in h ? h.note : undefined,
        late: Boolean("late" in h && h.late),
      });
    attendance.set(key, cur);
  }

  // Manifests: only runs with seeded state are stored; others are built on first read.
  const manifests = new Map<string, StoredManifest>();
  const manifestKey = (busId: string, date: string, direction: Direction) => `${busId}:${date}:${direction}`;
  const ensureManifest = (busId: string, date: string, direction: Direction) => {
    const key = manifestKey(busId, date, direction);
    let m = manifests.get(key);
    if (!m) {
      const bus = busesById.get(busId)!;
      m = {
        key,
        campId: bus.campId,
        busId,
        date,
        direction,
        rosterVersion: busRosterVersionByBus[busId] ?? 1,
        generatedAt: iso(now - 26 * 3_600_000),
        states: new Map(),
      };
      manifests.set(key, m);
    }
    return m;
  };
  for (const s of busManifestStatuses.filter((x) => x.status !== "not_riding")) {
    const bus = busesById.get(s.busId)!;
    const date = dayFor(bus.campId, s.dayOffset);
    const t = Date.parse(at(bus.campId, date, bus.depart[s.direction])) + s.minutesAfterDepart * MIN;
    if (t > now) continue;
    const m = ensureManifest(s.busId, date, s.direction);
    m.states.set(s.riderId, {
      status: s.status,
      at: iso(t),
      by: s.by,
      version: 2,
      history: [{ id: `mh_${s.riderId}_${hash(m.key)}`, actor: s.by, action: `Marked ${s.status.replace("_", " ")}`, at: iso(t) }],
    });
  }
  for (const b of busRosterBumps) {
    const bus = busesById.get(b.busId)!;
    const m = ensureManifest(b.busId, dayFor(bus.campId, b.dayOffset), b.direction);
    m.rosterVersion = b.from;
    m.bump = { to: b.to, summary: b.summary, added: b.added, removed: b.removed, changed: b.changed };
  }
  for (const c of busCancelledRuns) {
    const bus = busesById.get(c.busId)!;
    const date = dayFor(bus.campId, c.dayOffset);
    const m = ensureManifest(c.busId, date, c.direction);
    m.cancelled = { at: at(bus.campId, date, c.at), by: c.by, reason: c.reason };
  }

  const discrepancies: StoredDiscrepancy[] = busDiscrepancies.map((d) => {
    const bus = busesById.get(d.busId)!;
    const date = dayFor(bus.campId, d.dayOffset);
    const t = iso(Math.min(now - 5 * MIN, Date.parse(at(bus.campId, date, bus.depart[d.direction])) + d.minutesAfterDepart * MIN));
    return {
      id: d.id,
      campId: d.campId,
      type: d.type,
      busId: d.busId,
      busName: bus.name,
      date,
      direction: d.direction,
      note: d.note,
      reporter: d.reporter,
      at: t,
      status: d.status,
      resolution:
        "resolution" in d && d.resolution
          ? { note: d.resolution, by: "Lucas Fernandes", at: iso(Date.parse(t) + 2 * 3_600_000) }
          : undefined,
    };
  });

  const live: StoredLive[] = busLivePosts.map((p) => {
    const bus = busesById.get(p.busId)!;
    const date = todayIn(bus.campId, now);
    const departAt = Date.parse(at(bus.campId, date, bus.depart[p.direction]));
    return {
      id: p.id,
      campId: bus.campId,
      busId: p.busId,
      date,
      direction: p.direction,
      type: p.type,
      message: p.message,
      delayMinutes: "delayMinutes" in p ? p.delayMinutes : undefined,
      actorId: p.actorId,
      actorName: personName(p.actorId),
      postedAt: iso(departAt + p.minutesAfterDepart * MIN),
      corrected:
        "corrected" in p && p.corrected
          ? { at: iso(departAt + p.corrected.minutesAfterDepart * MIN), by: p.corrected.by, original: p.corrected.original }
          : undefined,
      retracted:
        "retracted" in p && p.retracted
          ? { at: iso(departAt + p.retracted.minutesAfterDepart * MIN), by: p.retracted.by, reason: p.retracted.reason }
          : undefined,
      version: 1,
    };
  });

  const posts: StoredPost[] = busChannelPosts.map((p) => {
    const bus = busesById.get(p.busId)!;
    return {
      id: p.id,
      campId: bus.campId,
      busId: p.busId,
      kind: p.kind,
      version: "version" in p ? p.version : undefined,
      summary: "summary" in p ? p.summary : undefined,
      body: "body" in p ? p.body : undefined,
      urgent: "urgent" in p ? Boolean(p.urgent) : false,
      authorId: "authorId" in p ? p.authorId : undefined,
      attachments: [],
      createdAt: iso(now - p.daysAgo * DAY - (p.daysAgo === 0 ? 2 * 3_600_000 : 5 * 3_600_000)),
    };
  });

  const rules = new Map<string, Rules>(
    busRuleSeed.map((r) => [
      r.termId,
      {
        ...r,
        tiers: r.tiers.map((t) => ({ ...t })),
        credits: { ...r.credits },
        reminders: [...r.reminders],
        notRidingReasons: [...r.notRidingReasons],
        version: 3,
      },
    ]),
  );
  const reasonCodes = new Map<string, ReasonCode & { campId: string }>(
    busReasonCodes.map((c) => [c.id, { ...c, appliesTo: [...c.appliesTo], version: 1 }]),
  );
  const exemptions = new Map<string, StoredExemption>(
    busExemptions.map((x) => [
      x.id,
      {
        id: x.id,
        campId: x.campId,
        householdId: x.householdId,
        houseNumber: x.houseNumber,
        type: x.type,
        amount: "amount" in x ? x.amount : undefined,
        reasonCodeId: x.reasonCodeId,
        grantedBy: x.grantedBy,
        grantedAt: iso(now - x.grantedDaysAgo * DAY),
        expiresOn: dayFor(x.campId, x.expiresOffset),
        status: x.status,
        note: "note" in x ? x.note : undefined,
        revokeReason: "revokeReason" in x ? x.revokeReason : undefined,
        version: 1,
      },
    ]),
  );
  const audit: (BusAudit & { campId: string })[] = busAuditSeed.map((a) => ({
    id: a.id,
    campId: a.campId,
    subject: a.subject,
    actor: a.actor,
    action: a.action,
    reason: "reason" in a ? a.reason : undefined,
    at: iso(now - a.daysAgo * DAY),
  }));

  const release = new Map<string, StoredRelease>();
  for (const r of busReleaseSeed) {
    const campId = terms.get(r.termId)!.campId;
    const windows: ReleaseWindow[] = r.windows.map((w) => {
      const opensAt = at(campId, dayFor(campId, w.opensOffset), w.opensAt);
      const closesAt = at(campId, dayFor(campId, w.closesOffset), w.closesAt);
      return {
        id: w.id,
        opensAt,
        closesAt,
        group: w.group,
        maxClaims: w.maxClaims,
        state: Date.parse(opensAt) > now ? "upcoming" : Date.parse(closesAt) < now ? "closed" : "open",
      };
    });
    release.set(r.termId, { termId: r.termId, mode: r.mode, windows, conflictRules: { ...r.conflictRules }, version: 2 });
  }

  const changeRequests = new Map<string, StoredChangeRequest>(
    busChangeRequests.map((c) => [
      c.id,
      {
        id: c.id,
        campId: "camp_alder",
        householdId: c.householdId,
        type: c.type,
        childId: c.childId,
        summary: c.summary,
        details: c.type === "stop" ? { amStopId: "stop_s2" } : {},
        effectiveDate: dayFor("camp_alder", c.effectiveOffset),
        reason: c.reason,
        status: c.status,
        decisionReason: "decisionReason" in c ? c.decisionReason : undefined,
        submittedAt: iso(now - c.submittedDaysAgo * DAY),
        submittedBy: c.submittedBy,
      },
    ]),
  );

  // The seeded release request points at the next Bus 2 morning shift, which Amara holds.
  const nextBus2Am = [...shifts.values()]
    .filter((x) => x.busId === "bus_2" && x.direction === "am" && x.date > todayIn("camp_alder", now) && !x.blockedReason)
    .sort((x, y) => x.date.localeCompare(y.date))[0];
  if (nextBus2Am && !nextBus2Am.assignments.some((x) => x.userId === "bv_amara")) {
    if (nextBus2Am.assignments.length >= nextBus2Am.staffing) nextBus2Am.assignments.pop();
    nextBus2Am.assignments.push(assign("bv_amara", iso(now - 9 * DAY)));
  }
  const approvals = new Map<string, StoredApproval>(
    busApprovals.map((a) => {
      const submittedAt = iso(now - a.submittedDaysAgo * DAY - 3_600_000);
      const requesterName =
        "requesterId" in a && a.requesterId
          ? personName(a.requesterId)
          : "requesterName" in a
            ? (a.requesterName ?? "Resident")
            : "Resident";
      return [
        a.id,
        {
          id: a.id,
          campId: a.campId,
          type: a.type,
          requesterId: "requesterId" in a ? a.requesterId : undefined,
          requesterName,
          houseNumber: a.houseNumber,
          summary: a.summary,
          submittedAt,
          state: a.state,
          swapId: "swapId" in a ? a.swapId : undefined,
          shiftId: a.type === "release" ? nextBus2Am?.id : undefined,
          changeRequestId: "changeRequestId" in a ? a.changeRequestId : undefined,
          overCapacity: "overCapacity" in a ? a.overCapacity : undefined,
          decidedBy: "decidedBy" in a ? a.decidedBy : undefined,
          decidedAt: "decidedBy" in a ? iso(Date.parse(submittedAt) + DAY) : undefined,
          decisionNote: "decisionNote" in a ? a.decisionNote : undefined,
          history: [{ id: `ah_${a.id}`, actor: requesterName, action: "Submitted the request", at: submittedAt }],
          version: 1,
        },
      ];
    }),
  );

  const rosterVersions = busRosterVersions.map((v) => ({
    termId: v.termId,
    version: v.version,
    at: iso(now - v.daysAgo * DAY),
    actor: v.actor,
    summary: v.summary,
  }));
  const statusTemplates = new Map<string, StatusTemplate & { campId: string }>(busStatusTemplates.map((t) => [t.id, { ...t }]));
  const notices: (BusNotice & { campId: string })[] = busNoticesSent.map((n) => ({ ...n, sentAt: iso(now - n.daysAgo * DAY - 3_600_000) }));
  const etaSharing = new Set(
    busEtaSharing.map((e) => `${e.busId}:${todayIn(busesById.get(e.busId)!.campId, now)}:${e.direction}:${e.userId}`),
  );

  return {
    terms,
    routes,
    vehicles,
    buses: busesById,
    supervision,
    schools: busSchools.map((s) => ({ ...s })),
    riders,
    enrollments,
    drafts: new Map<string, StoredDraft>(),
    attendance,
    rideIndex: new Map<string, { riderId: string; date: string; direction: Direction }>(),
    shifts,
    swaps,
    manifests,
    discrepancies,
    live,
    etaConsents: new Set(busEtaConsents),
    etaSharing,
    posts,
    rosterVersionByBus: new Map(Object.entries(busRosterVersionByBus)),
    rules,
    reasonCodes,
    exemptions,
    audit,
    release,
    templates,
    blackouts,
    holidays,
    rosterVersions,
    previews: new Map<string, { termId: string; stamp: number; input: import("@/lib/api/domains/bus/types").RosterPreviewInput }>(),
    proposals: new Map<string, import("@/lib/api/domains/bus/types").Proposal & { stamp: number }>(),
    approvals,
    changeRequests,
    notices,
    statusTemplates,
    dismissedSuggestions: new Set<string>(),
    extraVolunteers: busExtraVolunteers.map((v) => ({ ...v })),
    /** Bumped on any enrollment or assignment change: stale previews and proposals compare against it. */
    stamp: 1,
    seq: 1000,
    idempotency: new Map<string, unknown>(),
    rideKey,
    manifestKey,
  };
}

export type BusStore = ReturnType<typeof buildBusStore>;
export { personName as busPersonName };
