// Bus mock, run day: the daily manifest (boarding only through an authorised action), live status (manual, no GPS)
// and the bus participant channel.
import "server-only";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { delay } from "../../mock/core";
import { emit } from "../../mock/store";
import { at, todayIn, type BusStore, type StoredEntryState, type StoredManifest } from "../../mock/seeds/bus";
import type { BusApi } from "./contract";
import type { ChannelPost, Direction, Discrepancy, LiveStatus, LiveStatusType, Manifest, ManifestEntry, ManifestStatus } from "./types";
import { MIN, busDb, busOf, busSettingsDb, campEtaOn, requireTermManager, nextId, nowIso, once, personName, requireProgramme, ridersFor, routeName, stopOf, who, type Who } from "./mock-shared";
import { followedBuses } from "./mock-parent";

const ALL_TYPES: LiveStatusType[] = ["heading_home", "five_minutes", "delay", "departed", "arrived", "route_change", "cancelled", "emergency"];
const VOLUNTEER_TYPES: LiveStatusType[] = ["heading_home", "five_minutes", "delay", "departed", "arrived", "route_change"];
const PERSONNEL_TYPES: LiveStatusType[] = [...VOLUNTEER_TYPES, "emergency"];

function runShift(busId: string, date: string, direction: Direction) {
  return busDb().shifts.get(`sh_${busId}_${date}_${direction}`);
}

/** Assigned volunteer of the run, authorised personnel for the bus, coordinator or admin. */
function canOperate(w: Who, busId: string, date: string, direction: Direction) {
  if (w.coordinator || w.personnelBusIds.includes(busId)) return true;
  return Boolean(runShift(busId, date, direction)?.assignments.some((a) => a.userId === w.person.id));
}
function requireOperate(w: Who, busId: string, date: string, direction: Direction) {
  requireProgramme(w);
  if (!canOperate(w, busId, date, direction)) throw forbidden("Only the volunteers on this run, authorised bus personnel and coordinators can open the manifest.");
}
const checkDirection = (d: string): Direction => {
  if (d !== "am" && d !== "pm") throw notFound();
  return d;
};

function ensure(busId: string, date: string, direction: Direction): StoredManifest {
  const db = busDb();
  const key = db.manifestKey(busId, date, direction);
  let m = db.manifests.get(key);
  if (!m) {
    const bus = db.buses.get(busId)!;
    m = { key, campId: bus.campId, busId, date, direction, rosterVersion: db.rosterVersionByBus.get(busId) ?? 1, generatedAt: nowIso(), states: new Map() };
    db.manifests.set(key, m);
  }
  // A roster change queued for this run lands on first read: the banner shows what changed.
  if (m.bump) {
    m.lastChange = { from: m.rosterVersion, to: m.bump.to, at: new Date(Date.now() - 12 * MIN).toISOString(), added: m.bump.added, removed: m.bump.removed, changed: m.bump.changed, summary: m.bump.summary };
    m.rosterVersion = m.bump.to;
    db.rosterVersionByBus.set(busId, Math.max(db.rosterVersionByBus.get(busId) ?? 1, m.bump.to));
    delete m.bump;
  }
  return m;
}

function entries(m: StoredManifest): ManifestEntry[] {
  const db = busDb();
  const riders = db.riders.filter((r) => r.active && r.busId === m.busId);
  const scheduled = new Set(ridersFor(m.busId, m.date, m.direction).map((r) => r.id));
  return riders
    .filter((r) => scheduled.has(r.id) || m.states.has(r.id))
    .map((r) => {
      const att = db.attendance.get(db.rideKey(r.id, m.date, m.direction));
      const st = m.states.get(r.id);
      const status: ManifestStatus = st?.status ?? (att?.status === "not_riding" ? "not_riding" : "expected");
      return {
        id: r.id,
        childLabel: r.childLabel,
        grade: r.grade,
        stopId: stopOf(r, m.direction) ?? "",
        status,
        notRidingReason: status === "not_riding" ? (att?.reasonLabel ?? st?.reason) : undefined,
        statusAt: st?.at,
        statusBy: st?.by,
        version: st?.version ?? 1,
      };
    });
}

function counts(list: ManifestEntry[]): Manifest["counts"] {
  const c = { expected: 0, not_riding: 0, boarded: 0, absent: 0, dropped_off: 0, total: list.length };
  for (const e of list) c[e.status] += 1;
  return c;
}

function runDiscrepancies(busId: string, date: string, direction: Direction): Discrepancy[] {
  return busDb()
    .discrepancies.filter((d) => d.busId === busId && d.date === date && d.direction === direction)
    .map(({ campId: _c, ...d }) => (void _c, d))
    .sort((a, b) => b.at.localeCompare(a.at));
}

function addDiscrepancy(m: StoredManifest, type: Discrepancy["type"], note: string, reporter: string): Discrepancy {
  const db = busDb();
  const d = { id: nextId("dc"), campId: m.campId, type, busId: m.busId, busName: db.buses.get(m.busId)!.name, date: m.date, direction: m.direction, note, reporter, at: nowIso(), status: "open" as const };
  db.discrepancies.push(d);
  emit(m.campId, { topic: "bus:approvals", type: "bus.discrepancy", occurredAt: nowIso(), data: { id: d.id } });
  const { campId: _c, ...rest } = d; void _c;
  return rest;
}

function toManifest(m: StoredManifest): Manifest {
  const db = busDb();
  const bus = db.buses.get(m.busId)!;
  const route = db.routes.get(bus.routeId)!;
  const vehicle = db.vehicles.get(bus.vehicleId);
  const list = entries(m);
  const shift = runShift(m.busId, m.date, m.direction);
  const stops = route.stops
    .map((s) => ({ id: s.id, name: s.name, time: (m.direction === "am" ? s.amTime : s.pmTime) ?? "", entries: list.filter((e) => e.stopId === s.id) }))
    .filter((s) => s.entries.length);
  const orphan = list.filter((e) => !route.stops.some((s) => s.id === e.stopId));
  if (orphan.length) stops.push({ id: "unassigned", name: "Stop to be confirmed", time: "", entries: orphan });
  return {
    bus: { id: bus.id, name: bus.name },
    route: { id: route.id, name: route.name },
    vehicle: vehicle ? `${vehicle.name}${vehicle.plate ? ` (${vehicle.plate})` : ""}` : "Vehicle",
    capacity: vehicle?.seats ?? 0,
    date: m.date,
    direction: m.direction,
    rosterVersion: m.rosterVersion,
    generatedAt: m.generatedAt,
    cancelled: m.cancelled,
    volunteers: (shift?.assignments ?? []).map((a) => ({ id: a.userId, name: personName(a.userId), checkedIn: Boolean(a.checkedInAt) })),
    counts: counts(list),
    stops,
    discrepancies: runDiscrepancies(m.busId, m.date, m.direction),
    closedAt: m.closedAt,
    lastChange: m.lastChange,
    departed: db.live.some((l) => l.busId === m.busId && l.date === m.date && l.direction === m.direction && l.type === "departed" && !l.retracted),
  };
}

const ALLOWED: Record<ManifestStatus, ManifestStatus[]> = {
  expected: ["boarded", "absent"],
  not_riding: [],
  boarded: ["dropped_off"],
  absent: ["boarded"],
  dropped_off: [],
};
const statusLabel: Record<ManifestStatus, string> = { expected: "Expected", not_riding: "Not riding", boarded: "Boarded", absent: "Absent", dropped_off: "Dropped off" };

function toStatus(l: BusStore["live"][number], w: Who): LiveStatus {
  const db = busDb();
  const bus = db.buses.get(l.busId)!;
  const route = db.routes.get(bus.routeId);
  let eta: LiveStatus["eta"];
  if (route?.etaEnabled && campEtaOn(l.campId) && !l.retracted && (l.type === "five_minutes" || l.type === "heading_home" || l.type === "delay")) {
    const sharing = [...db.etaSharing].some((k) => k.startsWith(`${l.busId}:${l.date}:${l.direction}:`) && db.etaConsents.has(k.split(":")[3]!));
    const mine = db.riders.find((r) => r.householdId === w.household?.id && r.busId === l.busId && r.active);
    const stop = mine ? route.stops.find((s) => s.id === stopOf(mine, l.direction)) : undefined;
    const base = stop ? (l.direction === "am" ? stop.amTime : stop.pmTime) : undefined;
    if (sharing && base) {
      // Mock location updates: "5 minutes away" counts down from the post; other statuses use the stop time plus any delay.
      const now = Date.now();
      const t =
        l.type === "five_minutes"
          ? new Date(Date.parse(l.postedAt) + 5 * MIN)
          : new Date(Date.parse(at(l.campId, l.date, base)) + (l.delayMinutes ?? 0) * MIN);
      eta = { stopTime: t.toISOString(), minutesAway: Math.max(1, Math.round((t.getTime() - now) / MIN)) };
    }
  }
  return { id: l.id, busId: l.busId, date: l.date, direction: l.direction, type: l.type, message: l.message, delayMinutes: l.delayMinutes, routeChange: l.routeChange, actor: { id: l.actorId, name: l.actorName }, postedAt: l.postedAt, corrected: l.corrected, retracted: l.retracted, eta, version: l.version };
}

/** Mock location updates: while a volunteer shares, refresh the live board once a minute so the ETA counts down. */
function startEtaTicker(campId: string, busId: string, key: string) {
  const st = busSettingsDb();
  if (st.ticking.has(key)) return;
  st.ticking.add(key);
  const timer = setInterval(() => {
    if (!busDb().etaSharing.has(key) || !campEtaOn(campId)) {
      clearInterval(timer);
      st.ticking.delete(key);
      return;
    }
    emit(campId, { topic: `bus:${busId}:live`, type: "bus.live.eta", occurredAt: nowIso(), data: { busId } });
  }, MIN);
}

function requireFollower(w: Who, busId: string) {
  requireProgramme(w);
  if (!followedBuses(w).includes(busId)) throw forbidden("Live updates for this bus go to its families and the people running it.");
}

function toPost(p: BusStore["posts"][number], w: Who): ChannelPost {
  const db = busDb();
  const bus = db.buses.get(p.busId)!;
  return { id: p.id, kind: p.kind, version: p.version, busName: bus.name, routeName: routeName(bus.routeId), summary: p.summary, body: p.body, urgent: p.urgent, author: p.authorId ? { id: p.authorId, name: personName(p.authorId) } : undefined, attachments: p.attachments, createdAt: p.createdAt, canDelete: w.coordinator && p.kind === "announcement" };
}

export const busRunMock: Pick<
  BusApi,
  | "manifest"
  | "setManifestStatus"
  | "manifestEntryHistory"
  | "emergencyContact"
  | "reportDiscrepancy"
  | "closeManifest"
  | "resolveDiscrepancy"
  | "liveBoard"
  | "postLiveStatus"
  | "correctLiveStatus"
  | "retractLiveStatus"
  | "setEtaConsent"
  | "busProgramSettings"
  | "saveBusProgramSettings"
  | "setEtaSharing"
  | "sendEtaSample"
  | "busChannel"
  | "postChannel"
  | "deleteChannelPost"
> = {
  async manifest(session, campId, busId, date, dir) {
    await delay();
    const w = who(session, campId);
    const direction = checkDirection(dir);
    busOf(campId, busId);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw notFound();
    requireOperate(w, busId, date, direction);
    return toManifest(ensure(busId, date, direction));
  },

  async setManifestStatus(session, campId, busId, date, dir, entryId, input, key) {
    await delay();
    const w = who(session, campId);
    const direction = checkDirection(dir);
    busOf(campId, busId);
    requireOperate(w, busId, date, direction);
    return once(key, () => {
      const m = ensure(busId, date, direction);
      if (m.cancelled) throw conflict("run_cancelled", "This run was cancelled. Statuses can't change.");
      if (m.closedAt) throw conflict("manifest_closed", "This manifest is closed. Ask a coordinator to correct it.");
      if (input.rosterVersion !== m.rosterVersion) throw conflict("roster_changed", `The roster changed to version ${m.rosterVersion}. Review the changes, then mark again.`, toManifest(m));
      const list = entries(m);
      const entry = list.find((e) => e.id === entryId);
      if (!entry) throw notFound();
      let discrepancy: Discrepancy | undefined;
      if (input.correction) {
        if (!input.reason?.trim()) throw validation([{ field: "reason", code: "required", message: "Give a reason for the correction." }]);
      } else if (entry.status === "not_riding" && input.status === "boarded") {
        if (!input.override) throw conflict("not_riding_boarded", "A guardian marked this child Not riding. Confirm they're on the bus to record a discrepancy.");
        discrepancy = addDiscrepancy(m, "not_riding_boarded", `${entry.childLabel} boarded after a guardian marked Not riding.`, w.person.name);
      } else if (!ALLOWED[entry.status].includes(input.status)) {
        throw conflict("invalid_transition", `${statusLabel[entry.status]} can't change to ${statusLabel[input.status]}. Use Correct with a reason.`);
      }
      const prev = m.states.get(entryId);
      const st: StoredEntryState = {
        status: input.status,
        at: nowIso(),
        by: w.person.name,
        reason: input.reason?.trim() || undefined,
        version: (prev?.version ?? entry.version) + 1,
        history: [...(prev?.history ?? []), { id: nextId("mh"), actor: w.person.name, action: input.correction ? `Corrected to ${statusLabel[input.status]}` : `Marked ${statusLabel[input.status]}`, at: nowIso(), reason: input.reason?.trim() || undefined }],
      };
      m.states.set(entryId, st);
      emit(campId, { topic: `bus:${busId}:manifest`, type: "bus.manifest.status", occurredAt: nowIso(), data: { busId, date, direction, entryId, status: input.status } });
      const next = entries(m);
      return { entry: next.find((e) => e.id === entryId)!, counts: counts(next), discrepancy };
    });
  },

  async manifestEntryHistory(session, campId, busId, date, dir, entryId) {
    await delay();
    const w = who(session, campId);
    const direction = checkDirection(dir);
    requireOperate(w, busId, date, direction);
    const m = ensure(busId, date, direction);
    const db = busDb();
    const att = db.attendance.get(db.rideKey(entryId, date, direction));
    const items = [
      ...(att?.history ?? []).map((h) => ({ id: h.id, actor: h.actor, action: h.status === "not_riding" ? `Guardian marked Not riding${h.late ? " after the cutoff" : ""}` : "Guardian marked Riding", at: h.at, reason: h.reasonLabel })),
      ...(m.states.get(entryId)?.history ?? []),
    ].sort((a, b) => b.at.localeCompare(a.at));
    return { items };
  },

  async emergencyContact(session, campId, busId, date, dir, entryId) {
    await delay();
    const w = who(session, campId);
    const direction = checkDirection(dir);
    requireOperate(w, busId, date, direction);
    const db = busDb();
    const r = db.riders.find((x) => x.id === entryId && x.busId === busId);
    if (!r) throw notFound();
    const contacts = (db.enrollments.get(r.householdId)?.contacts ?? []).filter((c) => c.phone);
    db.audit.push({ id: nextId("ba"), campId, subject: "assignments", actor: w.person.name, action: `Viewed the emergency contact for a rider on ${db.buses.get(busId)!.name}`, at: nowIso() });
    return { contacts };
  },

  async reportDiscrepancy(session, campId, busId, date, dir, input, key) {
    await delay();
    const w = who(session, campId);
    const direction = checkDirection(dir);
    requireOperate(w, busId, date, direction);
    return once(key, () => {
      if (input.note.trim().length < 5) throw validation([{ field: "note", code: "required", message: "Describe what happened." }]);
      const m = ensure(busId, date, direction);
      const note = input.type === "headcount_mismatch" ? `Headcount ${input.headcount ?? "?"} on board, manifest shows ${counts(entries(m)).boarded}. ${input.note.trim()}` : input.note.trim();
      return addDiscrepancy(m, input.type, note, w.person.name);
    });
  },

  async closeManifest(session, campId, busId, date, dir, rosterVersion) {
    await delay();
    const w = who(session, campId);
    const direction = checkDirection(dir);
    requireOperate(w, busId, date, direction);
    const m = ensure(busId, date, direction);
    if (m.closedAt) throw conflict("manifest_closed", "This manifest is already closed.");
    if (rosterVersion !== m.rosterVersion) throw conflict("roster_changed", `The roster changed to version ${m.rosterVersion}. Review the changes before closing.`, toManifest(m));
    const list = entries(m);
    const boarded = list.filter((e) => e.status === "boarded");
    const created: Discrepancy[] = [];
    if (boarded.length) created.push(addDiscrepancy(m, "closed_boarded", `Closed with ${boarded.length} ${boarded.length === 1 ? "rider" : "riders"} still marked Boarded: ${boarded.map((e) => e.childLabel).join(", ")}.`, w.person.name));
    m.closedAt = nowIso();
    emit(campId, { topic: `bus:${busId}:manifest`, type: "bus.manifest.closed", occurredAt: nowIso(), data: { busId, date, direction } });
    return { closedAt: m.closedAt, discrepancies: created };
  },

  async resolveDiscrepancy(session, campId, discrepancyId, note) {
    await delay();
    const w = who(session, campId);
    if (!w.coordinator) throw forbidden("Only bus coordinators resolve discrepancies.");
    const d = busDb().discrepancies.find((x) => x.id === discrepancyId && x.campId === campId);
    if (!d) throw notFound();
    if (d.status === "resolved") throw conflict("already_resolved", "This discrepancy is already resolved.");
    if (!note.trim()) throw validation([{ field: "note", code: "required", message: "Say how it was resolved." }]);
    d.status = "resolved";
    d.resolution = { note: note.trim(), by: w.person.name, at: nowIso() };
    emit(campId, { topic: "bus:approvals", type: "bus.discrepancy", occurredAt: nowIso(), data: { id: d.id } });
    const { campId: _c, ...rest } = d; void _c;
    return rest;
  },

  async liveBoard(session, campId, busId, q) {
    await delay();
    const w = who(session, campId);
    const db = busDb();
    const bus = busOf(campId, busId);
    requireFollower(w, busId);
    const date = q.date && /^\d{4}-\d{2}-\d{2}$/.test(q.date) ? q.date : todayIn(campId);
    const route = db.routes.get(bus.routeId)!;
    const runs = (["am", "pm"] as const).map((d) => ({ direction: d, exists: Boolean(runShift(busId, date, d)) && !runShift(busId, date, d)?.blockedReason }));
    const nowMin = (() => {
      const parts = new Intl.DateTimeFormat("en-GB", { timeZone: w.tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
      return Number(parts.slice(0, 2)) * 60 + Number(parts.slice(3, 5));
    })();
    const direction: Direction = q.direction ?? (nowMin < 12 * 60 ? "am" : "pm");
    const items = db.live.filter((l) => l.busId === busId && l.date === date && l.direction === direction).sort((a, b) => b.postedAt.localeCompare(a.postedAt));
    const current = items.find((l) => !l.retracted);
    const operate = canOperate(w, busId, date, direction);
    const allowedTypes = w.coordinator ? ALL_TYPES : w.personnelBusIds.includes(busId) ? PERSONNEL_TYPES : operate ? VOLUNTEER_TYPES : [];
    return {
      bus: { id: bus.id, name: bus.name, routeName: route.name, etaEnabled: route.etaEnabled && campEtaOn(campId) },
      date,
      direction,
      runs,
      current: current ? toStatus(current, w) : undefined,
      items: items.map((l) => toStatus(l, w)),
      canPost: operate && allowedTypes.length > 0,
      allowedTypes,
      moderator: w.coordinator,
      myId: w.person.id,
      etaConsent: db.etaConsents.has(w.person.id),
      etaSharing: db.etaSharing.has(`${busId}:${date}:${direction}:${w.person.id}`),
      templates: [...db.statusTemplates.values()].filter((t) => t.campId === campId).map(({ campId: _c, ...t }) => (void _c, t)),
    };
  },

  async postLiveStatus(session, campId, busId, input, key) {
    await delay();
    const w = who(session, campId);
    const db = busDb();
    busOf(campId, busId);
    requireProgramme(w);
    if (!canOperate(w, busId, input.date, input.direction)) throw forbidden("Only volunteers on this run, bus personnel and coordinators can post live status.");
    const allowed = w.coordinator ? ALL_TYPES : w.personnelBusIds.includes(busId) ? PERSONNEL_TYPES : VOLUNTEER_TYPES;
    if (!allowed.includes(input.type)) throw forbidden("Only a coordinator can post this kind of status.");
    return once(key, () => {
      const errors: { field: string; code: string; message: string }[] = [];
      if (!input.message.trim()) errors.push({ field: "message", code: "required", message: "Write the update." });
      if (input.message.length > 280) errors.push({ field: "message", code: "too_long", message: "Keep it under 280 characters." });
      if (input.type === "delay" && !input.delayMinutes) errors.push({ field: "delayMinutes", code: "required", message: "Add the expected delay." });
      if (input.type === "route_change" && !input.routeChange?.trim()) errors.push({ field: "routeChange", code: "required", message: "Say what changed on the route." });
      if (errors.length) throw validation(errors);
      const recent = db.live.find((l) => l.busId === busId && l.date === input.date && l.direction === input.direction && l.type === input.type && !l.retracted && Date.now() - Date.parse(l.postedAt) < 15 * MIN);
      if (recent && !input.confirmDuplicate) throw conflict("duplicate_status", `${recent.actorName} posted this status ${Math.max(1, Math.round((Date.now() - Date.parse(recent.postedAt)) / MIN))} minutes ago.`, toStatus(recent, w));
      const l = { id: nextId("ls"), campId, busId, date: input.date, direction: input.direction, type: input.type, message: input.message.trim(), delayMinutes: input.delayMinutes, routeChange: input.routeChange?.trim() || undefined, actorId: w.person.id, actorName: w.person.name, postedAt: nowIso(), version: 1 };
      db.live.push(l);
      const m = ensure(busId, input.date, input.direction);
      if (input.type === "cancelled") m.cancelled = { at: nowIso(), by: w.person.name, reason: input.message.trim() };
      if (input.type === "departed") {
        const left = entries(m).filter((e) => e.status === "expected");
        if (left.length) addDiscrepancy(m, "departed_expected", `Departed with ${left.length} ${left.length === 1 ? "rider" : "riders"} still Expected: ${left.map((e) => e.childLabel).join(", ")}.`, w.person.name);
      }
      emit(campId, { topic: `bus:${busId}:live`, type: "bus.live.status", occurredAt: nowIso(), data: { busId, type: input.type, urgent: input.type === "emergency" || input.type === "cancelled" } });
      return toStatus(l, w);
    });
  },

  async correctLiveStatus(session, campId, busId, statusId, input, ifMatch) {
    await delay();
    const w = who(session, campId);
    requireProgramme(w);
    const l = busDb().live.find((x) => x.id === statusId && x.busId === busId && x.campId === campId);
    if (!l) throw notFound();
    if (l.actorId !== w.person.id && !w.coordinator) throw forbidden("You can correct only your own updates.");
    if (l.retracted) throw conflict("retracted", "This update was retracted.");
    if (Number(ifMatch) !== l.version) throw conflict("stale", "This update changed a moment ago.", toStatus(l, w));
    if (!input.message.trim()) throw validation([{ field: "message", code: "required", message: "Write the corrected update." }]);
    l.corrected = { at: nowIso(), by: w.person.name, original: l.corrected?.original ?? l.message };
    l.message = input.message.trim();
    if (input.delayMinutes !== undefined) l.delayMinutes = input.delayMinutes;
    l.version += 1;
    emit(campId, { topic: `bus:${busId}:live`, type: "bus.live.corrected", occurredAt: nowIso(), data: { busId } });
    return toStatus(l, w);
  },

  async retractLiveStatus(session, campId, busId, statusId, reason) {
    await delay();
    const w = who(session, campId);
    requireProgramme(w);
    const l = busDb().live.find((x) => x.id === statusId && x.busId === busId && x.campId === campId);
    if (!l) throw notFound();
    if (l.actorId !== w.person.id && !w.coordinator) throw forbidden("You can retract only your own updates.");
    if (l.retracted) throw conflict("retracted", "This update was already retracted.");
    if (!reason.trim()) throw validation([{ field: "reason", code: "required", message: "Say why you're retracting it." }]);
    l.retracted = { at: nowIso(), by: w.person.name, reason: reason.trim() };
    l.version += 1;
    if (l.type === "cancelled") {
      const m = busDb().manifests.get(busDb().manifestKey(busId, l.date, l.direction));
      if (m) delete m.cancelled;
    }
    emit(campId, { topic: `bus:${busId}:live`, type: "bus.live.retracted", occurredAt: nowIso(), data: { busId } });
    return toStatus(l, w);
  },

  async setEtaConsent(session, campId, granted) {
    await delay();
    const w = who(session, campId);
    requireProgramme(w);
    const db = busDb();
    if (granted) db.etaConsents.add(w.person.id);
    else {
      db.etaConsents.delete(w.person.id);
      for (const k of [...db.etaSharing]) if (k.endsWith(`:${w.person.id}`)) db.etaSharing.delete(k);
    }
    return { granted };
  },

  async busProgramSettings(session, campId) {
    await delay();
    const w = who(session, campId);
    requireTermManager(w);
    return { locationEta: campEtaOn(campId), version: busSettingsDb().version.get(campId) ?? 1 };
  },

  async saveBusProgramSettings(session, campId, input, version) {
    await delay();
    const w = who(session, campId);
    requireTermManager(w);
    const st = busSettingsDb();
    const current = st.version.get(campId) ?? 1;
    if (version !== current) throw problem(412, "version_mismatch", "Changed elsewhere", "Someone else changed these settings. We've loaded the latest version.");
    st.locationEta.set(campId, input.locationEta);
    st.version.set(campId, current + 1);
    if (!input.locationEta) {
      const db = busDb();
      for (const k of [...db.etaSharing]) if (db.buses.get(k.split(":")[0]!)?.campId === campId) db.etaSharing.delete(k);
    }
    return { locationEta: input.locationEta, version: current + 1 };
  },

  async setEtaSharing(session, campId, busId, input) {
    await delay();
    const w = who(session, campId);
    const db = busDb();
    const bus = busOf(campId, busId);
    requireProgramme(w);
    if (!canOperate(w, busId, input.date, input.direction)) throw forbidden("Only volunteers on this run can share an ETA.");
    if (!campEtaOn(campId)) throw conflict("eta_disabled", "Location-based ETA is off for this camp. Post manual statuses instead.");
    if (!db.routes.get(bus.routeId)?.etaEnabled) throw conflict("eta_disabled", "ETA sharing is off for this route.");
    if (input.active && !db.etaConsents.has(w.person.id)) throw conflict("consent_required", "Agree to share your location for ETA first.");
    const k = `${busId}:${input.date}:${input.direction}:${w.person.id}`;
    if (input.active) {
      db.etaSharing.add(k);
      startEtaTicker(campId, busId, k);
    } else db.etaSharing.delete(k);
    emit(campId, { topic: `bus:${busId}:live`, type: "bus.live.eta", occurredAt: nowIso(), data: { busId } });
    return { active: input.active };
  },

  async sendEtaSample(session, campId, busId) {
    await delay();
    const w = who(session, campId);
    requireProgramme(w);
    busOf(campId, busId);
    if (!busDb().etaConsents.has(w.person.id)) throw conflict("consent_required", "Agree to share your location for ETA first.");
  },

  async busChannel(session, campId, busId) {
    await delay();
    const w = who(session, campId);
    const db = busDb();
    const bus = busOf(campId, busId);
    requireFollower(w, busId);
    const items = db.posts.filter((p) => p.busId === busId && !p.deleted).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((p) => toPost(p, w));
    const today = todayIn(campId);
    return { bus: { id: bus.id, name: bus.name, routeName: routeName(bus.routeId) }, items, canPost: w.coordinator, canOpenManifest: canOperate(w, busId, today, "am") || canOperate(w, busId, today, "pm") };
  },

  async postChannel(session, campId, busId, input, key) {
    await delay();
    const w = who(session, campId);
    busOf(campId, busId);
    requireFollower(w, busId);
    if (!w.coordinator) throw forbidden("Only bus coordinators post announcements in the bus channel.");
    return once(key, () => {
      if (!input.body.trim()) throw validation([{ field: "body", code: "required", message: "Write the announcement." }]);
      if (input.body.length > 2000) throw validation([{ field: "body", code: "too_long", message: "Keep it under 2,000 characters." }]);
      const db = busDb();
      const p = { id: nextId("cp"), campId, busId, kind: "announcement" as const, body: input.body.trim(), urgent: input.urgent, authorId: w.person.id, attachments: [], createdAt: nowIso() };
      db.posts.push(p);
      emit(campId, { topic: `bus:${busId}:channel`, type: "bus.channel.post", occurredAt: nowIso(), data: { busId, urgent: input.urgent } });
      return toPost(p, w);
    });
  },

  async deleteChannelPost(session, campId, busId, postId) {
    await delay();
    const w = who(session, campId);
    if (!w.coordinator) throw forbidden("Only bus coordinators remove channel posts.");
    const p = busDb().posts.find((x) => x.id === postId && x.busId === busId && x.campId === campId && !x.deleted);
    if (!p) throw notFound();
    if (p.kind === "roster_change") throw conflict("roster_post", "Roster change posts are the record of each version and can't be removed.");
    p.deleted = true;
    emit(campId, { topic: `bus:${busId}:channel`, type: "bus.channel.post", occurredAt: nowIso(), data: { busId } });
  },
};
