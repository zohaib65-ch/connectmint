import "server-only";
import { blockSeeds, bookingSeeds, facilitySeeds, raceSlot, type FacilitySeed } from "@/demo-data/facilities";
import { featuresForPlan } from "@/lib/entitlements/plans";
import { addDaysToLocalDate, localDateInZone, minutesInZone, zonedToUtc } from "@/lib/format/date";
import { can } from "@/lib/permissions/access";
import type { Session } from "../../contract";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { accessIn, defineDomainStore, delay } from "../../mock/core";
import { store } from "../../mock/store";
import { mockUploadUrl } from "../../mock/uploads";
import { publishedEvents } from "../events/mock";
import type { FacilitiesApi } from "./contract";
import type {
  Block,
  Booking,
  BookingDetail,
  BookingHistory,
  BookingStatus,
  Equipment,
  Facility,
  FacilityAuditEntry,
  FacilityStatus,
  FacilitySummary,
  ManagedBooking,
  OpeningHours,
  Slot,
} from "./types";

// ---------------------------------------------------------------------------------------------------------------
// Store

type StoredFacility = Omit<FacilitySeed, "reopensInDays" | "photo"> & { photoUrl?: string; reopensOn?: string; version: number };
type StoredBooking = Omit<Booking, "facility" | "equipment" | "event" | "bookedBy"> & {
  facilityId: string;
  equipmentIds: string[];
  eventId?: string;
  bookedById: string;
  history: BookingHistory[];
  raceOnApprove?: boolean;
};
type StoredBlock = Omit<Block, "facilities" | "createdBy"> & { campId: string; facilityIds: string[]; createdById: string };

const tzOf = (campId: string) => store().camps.find((c) => c.id === campId)?.timeZone ?? "UTC";
const today = (campId: string) => localDateInZone(new Date(), tzOf(campId));
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const fromMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const isoWeekday = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
};
const nowIso = () => new Date().toISOString();

function buildBooking(seed: (typeof bookingSeeds)[number]): StoredBooking {
  const f = facilitySeeds.find((x) => x.id === seed.facilityId)!;
  const tz = tzOf(f.campId);
  const date = addDaysToLocalDate(today(f.campId), seed.day);
  const startsAt = zonedToUtc(date, seed.start, tz);
  const createdAt = new Date(Date.now() - (6 - Math.min(seed.day, 5)) * 86_400_000).toISOString();
  const history: BookingHistory[] = [{ status: "requested", at: createdAt, actor: { name: personName(seed.bookedById) } }];
  if (seed.status === "declined") history.push({ status: "declined", at: nowIso(), actor: { name: "Tariq Mansour" }, reason: seed.reason });
  if (seed.status === "cancelled_by_camp") history.push({ status: "cancelled_by_camp", at: nowIso(), actor: { name: "Tariq Mansour" }, reason: seed.reason });
  if (seed.status === "confirmed" && f.rules.requiresApproval) history.push({ status: "confirmed", at: createdAt, actor: { name: "Aiko Tanaka" } });
  return {
    id: seed.id,
    facilityId: seed.facilityId,
    date,
    start: seed.start,
    end: seed.end,
    startsAt,
    endsAt: zonedToUtc(date, seed.end, tz),
    guests: seed.guests,
    purpose: seed.purpose,
    equipmentIds: seed.equipmentIds ?? [],
    status: seed.status,
    bookedById: seed.bookedById,
    householdId: seed.householdId,
    createdAt,
    expiresAt: seed.status === "pending_approval" ? new Date(Date.now() + 48 * 3_600_000).toISOString() : undefined,
    cancellableUntil: new Date(new Date(startsAt).getTime() - f.rules.cancellationCutoffHours * 3_600_000).toISOString(),
    reason: seed.reason,
    version: 1,
    history,
    raceOnApprove: seed.raceOnApprove,
  };
}

export const facilitiesDb = defineDomainStore("facilities", () => {
  const facilities: StoredFacility[] = facilitySeeds.map(({ reopensInDays, photo, ...f }) => ({
    ...structuredClone(f),
    photoUrl: photo,
    reopensOn: reopensInDays !== undefined ? addDaysToLocalDate(today(f.campId), reopensInDays) : undefined,
    version: 1,
  }));
  const blocks: StoredBlock[] = blockSeeds.map((b) => ({
    id: b.id,
    campId: b.campId,
    facilityIds: b.facilityIds,
    startDate: addDaysToLocalDate(today(b.campId), b.startDay),
    endDate: addDaysToLocalDate(today(b.campId), b.endDay),
    allDay: b.allDay,
    from: b.from,
    to: b.to,
    reason: b.reason,
    note: b.note,
    createdById: b.createdById,
    createdAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
  }));
  const activity = new Map<string, FacilityAuditEntry[]>(
    facilities.map((f) => [
      f.id,
      f.status === "inactive"
        ? [{ id: `act_${f.id}_1`, at: new Date(Date.now() - 86_400_000).toISOString(), actor: { name: "Tariq Mansour" }, action: "Created the facility as a draft" }]
        : [
            { id: `act_${f.id}_1`, at: new Date(Date.now() - 40 * 86_400_000).toISOString(), actor: { name: "Aiko Tanaka" }, action: "Opened the facility for booking" },
            { id: `act_${f.id}_2`, at: new Date(Date.now() - 10 * 86_400_000).toISOString(), actor: { name: "Tariq Mansour" }, action: "Updated the booking rules" },
          ],
    ]),
  );
  return { facilities, bookings: bookingSeeds.map(buildBooking), blocks, activity, raceUsed: false, idempotency: new Map<string, unknown>(), seq: 1 };
});
const db = () => facilitiesDb();
const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${(db().seq += 1).toString(36)}`;

function personName(id: string) {
  return store().people.find((p) => p.id === id)?.name ?? "Resident";
}
const houseOf = (householdId: string) => store().households.find((h) => h.id === householdId)?.houseNumber ?? "";

// ---------------------------------------------------------------------------------------------------------------
// Caller

function viewer(session: Session, campId: string) {
  const { person, camp, access } = accessIn(session, campId);
  if (!(featuresForPlan(camp.plan) as readonly string[]).includes("facilities"))
    throw problem(423, "plan_locked", "Plus feature", "Facilities are part of the Plus plan.", { feature: "facilities" } as never);
  const m = person.memberships.find((x) => x.campId === campId)!;
  const resident = m.roles.includes("resident");
  const manage = can(access, "facility.manage");
  if (!resident && !manage) throw forbidden("Facilities are for residents and camp managers. Ask your camp admin if you need access.");
  return { person, camp, access, manage, householdId: resident ? m.householdId : undefined, tz: camp.timeZone };
}
type Viewer = ReturnType<typeof viewer>;
const requireManage = (v: Viewer) => {
  if (!v.manage) throw forbidden("Facility management needs the facility management permission. Ask your camp admin.");
};

/** Timer-driven server behaviour: past confirmed bookings complete; unanswered requests expire. */
function tick() {
  const now = Date.now();
  for (const b of db().bookings) {
    if (b.status === "confirmed" && new Date(b.endsAt).getTime() < now) b.status = "completed";
    if (b.status === "pending_approval" && b.expiresAt && new Date(b.expiresAt).getTime() < now) {
      b.status = "expired";
      b.history.push({ status: "expired", at: nowIso() });
    }
  }
}

function findFacility(v: Viewer, id: string) {
  const f = db().facilities.find((x) => x.id === id && x.campId === v.camp.id);
  if (!f || (f.status === "inactive" && !v.manage)) throw notFound();
  return f;
}

const ACTIVE: BookingStatus[] = ["confirmed", "pending_approval"];
const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) => aStart < bEnd && bStart < aEnd;

function blockOn(f: StoredFacility, date: string, start: number, end: number) {
  return db().blocks.find(
    (b) =>
      b.facilityIds.includes(f.id) &&
      date >= b.startDate &&
      date <= b.endDate &&
      (b.allDay || overlaps(start, end, toMin(b.from ?? "00:00"), toMin(b.to ?? "23:59"))),
  );
}

const blockLabel: Record<Block["reason"], string> = { maintenance: "Maintenance", camp_event: "Camp event", cleaning: "Cleaning", weather: "Weather", other: "Blocked" };

function toBooking(b: StoredBooking): Booking {
  const f = db().facilities.find((x) => x.id === b.facilityId)!;
  const ev = b.eventId ? publishedEvents(f.campId).find((e) => e.id === b.eventId) : undefined;
  const { facilityId: _f, equipmentIds, eventId: _e, bookedById, history: _h, raceOnApprove: _r, ...rest } = b;
  void [_f, _e, _h, _r];
  return {
    ...rest,
    facility: { id: f.id, name: f.name },
    equipment: equipmentIds.map((id) => ({ id, name: f.equipment.find((e) => e.id === id)?.name ?? "Equipment" })),
    event: ev ? { id: ev.id, title: ev.title } : undefined,
    bookedBy: { id: bookedById, name: personName(bookedById) },
  };
}
const toManaged = (b: StoredBooking): ManagedBooking => ({
  ...toBooking(b),
  booker: { name: personName(b.bookedById), houseNumber: houseOf(b.householdId) },
  overlapsPending:
    b.status === "pending_approval" &&
    db().bookings.some((o) => o.id !== b.id && o.facilityId === b.facilityId && o.status === "pending_approval" && o.date === b.date && overlaps(toMin(o.start), toMin(o.end), toMin(b.start), toMin(b.end))),
});

function activeFutureFor(householdId: string | undefined, facilityId: string) {
  if (!householdId) return 0;
  const now = Date.now();
  return db().bookings.filter((b) => b.householdId === householdId && b.facilityId === facilityId && ACTIVE.includes(b.status) && new Date(b.startsAt).getTime() > now).length;
}

function summary(f: StoredFacility): FacilitySummary {
  return {
    id: f.id,
    name: f.name,
    type: f.type,
    photoUrl: f.photoUrl,
    capacity: f.capacity,
    status: f.status,
    requiresApproval: f.rules.requiresApproval,
    maintenanceNote: f.maintenanceNote,
    reopensOn: f.reopensOn,
    equipmentOutOfService: f.equipment.filter((e) => e.status === "out_of_service").length,
    equipment: f.equipment.map((e) => ({ name: e.name, status: e.status })),
  };
}

function detail(v: Viewer, f: StoredFacility): Facility {
  const t = today(f.campId);
  const horizon = addDaysToLocalDate(t, 30);
  const active = activeFutureFor(v.householdId, f.id);
  let blockedReason: string | undefined;
  if (!v.householdId) blockedReason = "Bookings are made by residents for their household.";
  else if (f.status === "closed_maintenance") blockedReason = "This facility is closed for maintenance.";
  else if (f.status === "inactive") blockedReason = "This facility isn't open for booking yet.";
  else if (active >= f.rules.maxActiveBookingsPerHousehold)
    blockedReason = `Your household already has ${active} upcoming ${active === 1 ? "booking" : "bookings"} here, the most allowed. Cancel one or wait until it has passed.`;
  return {
    ...summary(f),
    description: f.description,
    location: f.location,
    maxGuests: f.maxGuests,
    hours: f.hours,
    slotMinutes: f.slotMinutes,
    rules: f.rules,
    rulesText: f.rulesText,
    equipment: f.equipment,
    upcomingBlocks: db()
      .blocks.filter((b) => b.facilityIds.includes(f.id) && b.endDate >= t && b.startDate <= horizon)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .map((b) => ({ startDate: b.startDate, endDate: b.endDate, allDay: b.allDay, from: b.from, to: b.to, reason: b.reason, note: b.note })),
    setup: f.setup,
    booking: { eligible: Boolean(v.householdId), canBook: !blockedReason, blockedReason, activeBookings: active },
    linkableEvents: publishedEvents(f.campId)
      .filter((e) => e.startsAt > nowIso())
      .slice(0, 8)
      .map((e) => ({ id: e.id, title: e.title, date: localDateInZone(e.startsAt, v.tz) })),
    canManage: v.manage,
    version: f.version,
  };
}

function slotsFor(v: Viewer, f: StoredFacility, date: string) {
  const h = f.hours.find((x) => x.weekday === isoWeekday(date));
  const t = today(f.campId);
  const nowMin = minutesInZone(new Date(), f.campId ? tzOf(f.campId) : "UTC");
  if (!h || h.closed || !h.opens || !h.closes || f.status === "closed_maintenance" || f.status === "inactive") return { open: false, slots: [] as Slot[] };
  const slots: Slot[] = [];
  for (let m = toMin(h.opens); m + f.slotMinutes <= toMin(h.closes); m += f.slotMinutes) {
    const start = fromMin(m);
    const end = fromMin(m + f.slotMinutes);
    const slot: Slot = { start, end, state: "free" };
    const block = blockOn(f, date, m, m + f.slotMinutes);
    const booking = db().bookings.find((b) => b.facilityId === f.id && b.date === date && ACTIVE.includes(b.status) && overlaps(toMin(b.start), toMin(b.end), m, m + f.slotMinutes));
    if (date < t || (date === t && m <= nowMin)) slot.state = "closed";
    else if (block) {
      slot.state = "blocked";
      slot.blockReason = block.note ?? blockLabel[block.reason];
    } else if (booking) {
      const mine = v.householdId && booking.householdId === v.householdId;
      slot.state = mine ? "mine" : booking.status === "pending_approval" ? "pending" : "booked";
      if (mine || v.manage) slot.bookingId = booking.id;
      if (v.manage) slot.booker = { name: personName(booking.bookedById), houseNumber: houseOf(booking.householdId) };
    }
    slots.push(slot);
  }
  return { open: true, opens: h.opens, closes: h.closes, slots };
}

function logActivity(f: StoredFacility, v: Viewer, action: string, detailText?: string) {
  const list = db().activity.get(f.id) ?? [];
  list.unshift({ id: newId("act"), at: nowIso(), actor: { name: v.person.name }, action, detail: detailText });
  db().activity.set(f.id, list);
}

async function once<T>(key: string | undefined, fn: () => T): Promise<T> {
  if (key && db().idempotency.has(key)) return db().idempotency.get(key) as T;
  const out = fn();
  if (key) db().idempotency.set(key, out);
  return out;
}

function findBooking(v: Viewer, id: string) {
  tick();
  const b = db().bookings.find((x) => x.id === id);
  const f = b ? db().facilities.find((x) => x.id === b.facilityId && x.campId === v.camp.id) : undefined;
  if (!b || !f || (!v.manage && b.householdId !== v.householdId)) throw notFound();
  return { b, f };
}

const checkVersion = (current: number, sent: number) => {
  if (current !== sent) throw problem(412, "version_mismatch", "Changed since you opened it", "This changed a moment ago. Check its status.");
};

function bookingsOutside(f: StoredFacility, hours: OpeningHours[]) {
  return db().bookings.filter((b) => {
    if (b.facilityId !== f.id || !ACTIVE.includes(b.status) || new Date(b.startsAt).getTime() < Date.now()) return false;
    const h = hours.find((x) => x.weekday === isoWeekday(b.date));
    return !h || h.closed || !h.opens || !h.closes || toMin(b.start) < toMin(h.opens) || toMin(b.end) > toMin(h.closes);
  }).length;
}

function affected(campId: string, input: { facilityIds: string[]; startDate: string; endDate: string; allDay: boolean; from?: string; to?: string }) {
  const now = Date.now();
  return db().bookings.filter((b) => {
    const f = db().facilities.find((x) => x.id === b.facilityId);
    if (!f || f.campId !== campId || !input.facilityIds.includes(b.facilityId) || !ACTIVE.includes(b.status)) return false;
    if (new Date(b.startsAt).getTime() < now || b.date < input.startDate || b.date > input.endDate) return false;
    return input.allDay || overlaps(toMin(b.start), toMin(b.end), toMin(input.from ?? "00:00"), toMin(input.to ?? "23:59"));
  });
}

const toBlock = (b: StoredBlock): Block => ({
  id: b.id,
  facilities: b.facilityIds.map((id) => ({ id, name: db().facilities.find((f) => f.id === id)?.name ?? "Facility" })),
  startDate: b.startDate,
  endDate: b.endDate,
  allDay: b.allDay,
  from: b.from,
  to: b.to,
  reason: b.reason,
  note: b.note,
  createdBy: { name: personName(b.createdById) },
  createdAt: b.createdAt,
});

// ---------------------------------------------------------------------------------------------------------------

export const facilitiesMock: FacilitiesApi = {
  async facilities(session, campId, q) {
    await delay();
    const v = viewer(session, campId);
    tick();
    let list = db().facilities.filter((f) => f.campId === campId && (f.status !== "inactive" || (q.includeInactive && v.manage)));
    if (q.q) list = list.filter((f) => f.name.toLowerCase().includes(q.q!.toLowerCase()));
    if (q.type) list = list.filter((f) => f.type === q.type);
    if (q.minCapacity) list = list.filter((f) => f.capacity >= q.minCapacity!);
    if (q.equipment) list = list.filter((f) => f.equipment.some((e) => e.name.toLowerCase().includes(q.equipment!.toLowerCase())));
    const order: Record<FacilityStatus, number> = { active: 0, limited: 1, inactive: 2, closed_maintenance: 3 };
    const items = list
      .sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name))
      .map((f) => {
        const s = summary(f);
        if (q.availableOn && q.from && q.durationMinutes) {
          const start = toMin(q.from);
          const { open, slots } = slotsFor(v, f, q.availableOn);
          const needed = slots.filter((x) => toMin(x.start) >= start && toMin(x.start) < start + q.durationMinutes!);
          s.availableForQuery = open && needed.length > 0 && needed.length * f.slotMinutes >= q.durationMinutes && needed.every((x) => x.state === "free");
        }
        return s;
      });
    return { items, total: items.length, canManage: v.manage };
  },

  async facility(session, campId, facilityId) {
    await delay();
    const v = viewer(session, campId);
    tick();
    return detail(v, findFacility(v, facilityId));
  },

  async facilityAvailability(session, campId, facilityId, from, to) {
    await delay();
    const v = viewer(session, campId);
    tick();
    const f = findFacility(v, facilityId);
    if (addDaysToLocalDate(from, 31) <= to) throw validation([{ field: "to", code: "range_too_long", message: "Choose a range of 31 days or less." }]);
    const days = [];
    for (let d = from; d <= to; d = addDaysToLocalDate(d, 1)) days.push({ date: d, ...slotsFor(v, f, d) });
    return { timeZone: v.tz, slotMinutes: f.slotMinutes, days };
  },

  async createFacilityBooking(session, campId, facilityId, input, key) {
    await delay();
    const v = viewer(session, campId);
    tick();
    return once(key, () => {
      const f = findFacility(v, facilityId);
      if (!v.householdId) throw forbidden("Bookings are made by residents for their household.");
      if (f.status === "closed_maintenance") throw conflict("facility_closed", `${f.name} is closed for maintenance. Pick another facility.`);
      if (activeFutureFor(v.householdId, f.id) >= f.rules.maxActiveBookingsPerHousehold)
        throw problem(403, "booking_limit_reached", "Booking limit reached", "Your household has reached its limit of upcoming bookings here. Cancel one first.");
      const startMin = toMin(input.start);
      const endMin = toMin(input.end);
      const startsAt = zonedToUtc(input.date, input.start, v.tz);
      const hoursAhead = (new Date(startsAt).getTime() - Date.now()) / 3_600_000;
      if (hoursAhead < f.rules.minNoticeHours) throw conflict("notice_too_short", `Book at least ${f.rules.minNoticeHours} ${f.rules.minNoticeHours === 1 ? "hour" : "hours"} ahead. Pick a later time.`);
      if (input.date > addDaysToLocalDate(today(campId), f.rules.maxDaysAhead)) throw conflict("too_far_ahead", `You can book up to ${f.rules.maxDaysAhead} days ahead. Pick an earlier date.`);
      const h = f.hours.find((x) => x.weekday === isoWeekday(input.date));
      if (!h || h.closed || !h.opens || !h.closes) throw conflict("outside_hours", "The facility is closed on this date. Pick another date.");
      if (startMin < toMin(h.opens) || endMin > toMin(h.closes) || (startMin - toMin(h.opens)) % f.slotMinutes !== 0)
        throw conflict("outside_hours", `Bookings here run between ${h.opens} and ${h.closes}. Pick a time inside those hours.`);
      const duration = endMin - startMin;
      if (duration < f.rules.minDurationMinutes || duration > f.rules.maxDurationMinutes)
        throw conflict("duration_out_of_range", `Bookings here run ${f.rules.minDurationMinutes / 60} to ${f.rules.maxDurationMinutes / 60} hours. Pick a different end time.`);
      if (blockOn(f, input.date, startMin, endMin)) throw conflict("blocked_date", "This date is now blocked for maintenance. Pick another date.");
      if (input.guests > f.maxGuests) throw validation([{ field: "guests", code: "guests_over_capacity", message: `Enter up to ${f.maxGuests} guests, the most this space allows.` }]);
      if (input.eventId && !publishedEvents(campId).some((e) => e.id === input.eventId)) throw validation([{ field: "eventId", code: "invalid", message: "Pick an event from the list." }]);
      // The race: another household books this slot between the availability read and the submit.
      const race = !db().raceUsed && f.id === raceSlot.facilityId && input.date === addDaysToLocalDate(today(campId), raceSlot.day) && overlaps(startMin, endMin, toMin(raceSlot.start), toMin(raceSlot.start) + 60);
      if (race) {
        db().raceUsed = true;
        db().bookings.push(
          buildBooking({ id: newId("bk"), facilityId: f.id, day: raceSlot.day, start: raceSlot.start, end: fromMin(toMin(raceSlot.start) + 60), householdId: raceSlot.householdId, bookedById: raceSlot.bookedById, guests: 2, purpose: "Evening game", status: "confirmed" }),
        );
      }
      const clash = db().bookings.find(
        (b) => b.facilityId === f.id && b.date === input.date && ACTIVE.includes(b.status) && overlaps(startMin, endMin, toMin(b.start) - f.rules.bufferMinutes, toMin(b.end) + f.rules.bufferMinutes),
      );
      if (clash) throw conflict("slot_taken", `Someone booked ${clash.start} to ${clash.end} a moment ago. The calendar is updated. Pick another time.`);
      const status: BookingStatus = f.rules.requiresApproval ? "pending_approval" : "confirmed";
      const b: StoredBooking = {
        id: newId("bk"),
        facilityId: f.id,
        date: input.date,
        start: input.start,
        end: input.end,
        startsAt,
        endsAt: zonedToUtc(input.date, input.end, v.tz),
        guests: input.guests,
        purpose: input.purpose.trim(),
        equipmentIds: input.equipmentIds.filter((id) => f.equipment.some((e) => e.id === id)),
        eventId: input.eventId,
        status,
        bookedById: v.person.id,
        householdId: v.householdId,
        createdAt: nowIso(),
        expiresAt: status === "pending_approval" ? new Date(Date.now() + 48 * 3_600_000).toISOString() : undefined,
        cancellableUntil: new Date(new Date(startsAt).getTime() - f.rules.cancellationCutoffHours * 3_600_000).toISOString(),
        version: 1,
        history: [{ status: "requested", at: nowIso(), actor: { name: v.person.name } }, ...(status === "confirmed" ? [{ status: "confirmed" as const, at: nowIso() }] : [])],
      };
      db().bookings.push(b);
      return toBooking(b);
    });
  },

  async myFacilityBookings(session, campId, status) {
    await delay();
    const v = viewer(session, campId);
    if (!v.householdId) throw forbidden("My bookings is for residents. Camp managers can see all bookings in Facility management.");
    tick();
    const groups: Record<typeof status, BookingStatus[]> = {
      upcoming: ["confirmed", "pending_approval"],
      past: ["completed"],
      cancelled: ["declined", "cancelled", "cancelled_by_camp", "expired"],
    };
    const items = db()
      .bookings.filter((b) => b.householdId === v.householdId && groups[status].includes(b.status) && db().facilities.some((f) => f.id === b.facilityId && f.campId === campId))
      .sort((a, b) => (status === "upcoming" ? a.startsAt.localeCompare(b.startsAt) : b.startsAt.localeCompare(a.startsAt)))
      .map(toBooking);
    return { items, total: items.length };
  },

  async facilityBooking(session, campId, bookingId) {
    await delay();
    const v = viewer(session, campId);
    const { b } = findBooking(v, bookingId);
    const out: BookingDetail = { ...toBooking(b), history: b.history };
    return out;
  },

  async cancelFacilityBooking(session, campId, bookingId, reason, version, key) {
    await delay();
    const v = viewer(session, campId);
    return once(key, () => {
      const { b, f } = findBooking(v, bookingId);
      if (!ACTIVE.includes(b.status)) throw conflict("already_cancelled", "This booking was already cancelled or has ended.");
      checkVersion(b.version, version);
      const own = b.householdId === v.householdId;
      if (!own && !reason?.trim()) throw validation([{ field: "reason", code: "required", message: "Tell the household why you're cancelling." }]);
      if (own && !v.manage && new Date(b.cancellableUntil).getTime() < Date.now())
        throw conflict("cancellation_cutoff_passed", "The cancellation cutoff has passed. Contact your camp admin to cancel.");
      b.status = own ? "cancelled" : "cancelled_by_camp";
      b.reason = own ? undefined : reason?.trim();
      b.version += 1;
      b.history.push({ status: b.status, at: nowIso(), actor: { name: v.person.name }, reason: b.reason });
      if (!own) logActivity(f, v, "Cancelled a booking", `${b.date} ${b.start} to ${b.end}`);
      return toBooking(b);
    });
  },

  async facilityBookings(session, campId, q) {
    await delay();
    const v = viewer(session, campId);
    requireManage(v);
    tick();
    const t = today(campId);
    let list = db().bookings.filter((b) => db().facilities.some((f) => f.id === b.facilityId && f.campId === campId));
    if (q.status && q.status !== "all") list = list.filter((b) => (q.status === "cancelled" ? ["cancelled", "cancelled_by_camp", "expired"].includes(b.status) : b.status === q.status));
    else if (!q.from && !q.to && q.status !== "all") list = list.filter((b) => b.date >= t);
    if (q.facilityId) list = list.filter((b) => b.facilityId === q.facilityId);
    if (q.from) list = list.filter((b) => b.date >= q.from!);
    if (q.to) list = list.filter((b) => b.date <= q.to!);
    const items = list.sort((a, b) => (q.status === "pending_approval" ? a.createdAt.localeCompare(b.createdAt) : a.startsAt.localeCompare(b.startsAt))).map(toManaged);
    return { items, total: items.length };
  },

  async decideFacilityBooking(session, campId, bookingId, input, version, key) {
    await delay();
    const v = viewer(session, campId);
    requireManage(v);
    return once(key, () => {
      const { b, f } = findBooking(v, bookingId);
      if (b.status !== "pending_approval") throw conflict("already_decided", "Another manager already decided this request.");
      checkVersion(b.version, version);
      if (input.decision === "decline") {
        if (!input.reason || input.reason.trim().length < 5) throw validation([{ field: "reason", code: "too_short", message: "Tell the household why, in 5 to 500 characters." }]);
        b.status = "declined";
        b.reason = input.reason.trim();
      } else {
        if (b.raceOnApprove) {
          b.raceOnApprove = false;
          db().bookings.push(buildBooking({ id: newId("bk"), facilityId: f.id, day: 0, start: b.start, end: b.end, householdId: "hh_156", bookedById: "u_lucas", guests: 10, purpose: "Swim club social", status: "confirmed" }));
          const raced = db().bookings.at(-1)!;
          raced.date = b.date;
          raced.startsAt = b.startsAt;
          raced.endsAt = b.endsAt;
        }
        const clash = db().bookings.find((o) => o.id !== b.id && o.facilityId === b.facilityId && o.date === b.date && o.status === "confirmed" && overlaps(toMin(o.start), toMin(o.end), toMin(b.start), toMin(b.end)));
        if (clash) throw conflict("slot_taken", "This time now overlaps a confirmed booking, so it can't be approved. Decline it with a reason.");
        b.status = "confirmed";
        b.note = input.note?.trim() || undefined;
      }
      b.version += 1;
      b.history.push({ status: b.status, at: nowIso(), actor: { name: v.person.name }, reason: b.reason ?? b.note });
      return toBooking(b);
    });
  },

  async createFacility(session, campId, input) {
    await delay();
    const v = viewer(session, campId);
    requireManage(v);
    const name = input.name.trim();
    if (db().facilities.some((f) => f.campId === campId && f.name.toLowerCase() === name.toLowerCase()))
      throw validation([{ field: "name", code: "name_taken", message: "A facility with this name already exists." }]);
    const f: StoredFacility = {
      id: newId("fac"),
      campId,
      name,
      type: input.type,
      status: "inactive",
      capacity: input.capacity,
      maxGuests: input.capacity,
      slotMinutes: 60,
      hours: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, closed: true })),
      rules: { requiresApproval: false, approvalExpiry: "48h", minNoticeHours: 1, maxDaysAhead: 14, minDurationMinutes: 60, maxDurationMinutes: 120, bufferMinutes: 0, maxActiveBookingsPerHousehold: 2, cancellationCutoffHours: 2 },
      rulesText: "",
      equipment: [],
      setup: { hoursSet: false, rulesSet: false },
      version: 1,
    };
    db().facilities.push(f);
    db().activity.set(f.id, []);
    logActivity(f, v, "Created the facility as a draft");
    return detail(v, f);
  },

  async updateFacility(session, campId, facilityId, input, version) {
    await delay();
    const v = viewer(session, campId);
    requireManage(v);
    const f = findFacility(v, facilityId);
    checkVersion(f.version, version);
    if (input.name && db().facilities.some((x) => x.id !== f.id && x.campId === campId && x.name.toLowerCase() === input.name!.trim().toLowerCase()))
      throw validation([{ field: "name", code: "name_taken", message: "A facility with this name already exists." }]);
    const capacity = input.capacity ?? f.capacity;
    if ((input.maxGuests ?? f.maxGuests) > capacity) throw validation([{ field: "maxGuests", code: "max_guests_over_capacity", message: `Max guests can't be more than the capacity of ${capacity}.` }]);
    const rulesChanged = Boolean(input.rules || input.rulesText !== undefined || input.maxGuests !== undefined);
    const { photoUploadId, ...fields } = input;
    Object.assign(f, { ...fields, name: input.name?.trim() ?? f.name });
    if (photoUploadId) f.photoUrl = mockUploadUrl(photoUploadId);
    if (rulesChanged && f.rulesText.trim().length >= 10) f.setup.rulesSet = true;
    f.version += 1;
    logActivity(f, v, rulesChanged ? "Updated the booking rules" : "Updated the details");
    const bookingsAffected = db().bookings.filter(
      (b) => b.facilityId === f.id && ACTIVE.includes(b.status) && new Date(b.startsAt).getTime() > Date.now() && (toMin(b.end) - toMin(b.start) > f.rules.maxDurationMinutes || b.guests > f.maxGuests),
    ).length;
    return { ...detail(v, f), bookingsAffected };
  },

  async setFacilityHours(session, campId, facilityId, hours, version) {
    await delay();
    const v = viewer(session, campId);
    requireManage(v);
    const f = findFacility(v, facilityId);
    checkVersion(f.version, version);
    const bad = hours.find((h) => !h.closed && (!h.opens || !h.closes || toMin(h.closes) <= toMin(h.opens)));
    if (bad) throw validation([{ field: `hours.${bad.weekday - 1}.closes`, code: "closes_before_opens", message: "Closing time must be after opening time." }]);
    f.hours = hours.map((h) => (h.closed ? { weekday: h.weekday, closed: true } : h));
    f.setup.hoursSet = f.hours.some((h) => !h.closed);
    f.version += 1;
    logActivity(f, v, "Changed the opening hours");
    return { hours: f.hours, version: f.version, bookingsOutsideHours: bookingsOutside(f, f.hours) };
  },

  async setFacilityStatus(session, campId, facilityId, input, version) {
    await delay();
    const v = viewer(session, campId);
    requireManage(v);
    const f = findFacility(v, facilityId);
    checkVersion(f.version, version);
    const future = db().bookings.filter((b) => b.facilityId === f.id && ACTIVE.includes(b.status) && new Date(b.startsAt).getTime() > Date.now());
    if (input.status === "active" && f.status === "inactive" && !(f.setup.hoursSet && f.setup.rulesSet))
      throw conflict("setup_incomplete", "Add opening hours and booking rules first.");
    if (input.status === "inactive" && future.length) throw problem(409, "has_future_bookings", "Future bookings", `${future.length} future bookings must be cancelled first.`, { current: { count: future.length } });
    let bookingsInClosure: number | undefined;
    if (input.status === "closed_maintenance") {
      if (!input.maintenanceNote || input.maintenanceNote.trim().length < 5) throw validation([{ field: "maintenanceNote", code: "required", message: "Tell residents why it's closed." }]);
      bookingsInClosure = future.filter((b) => !input.reopensOn || b.date < input.reopensOn).length;
      f.maintenanceNote = input.maintenanceNote.trim();
      f.reopensOn = input.reopensOn;
    } else {
      f.maintenanceNote = undefined;
      f.reopensOn = undefined;
    }
    const labels: Record<FacilityStatus, string> = { active: "Opened the facility for booking", limited: "Marked the facility as limited", closed_maintenance: "Closed the facility for maintenance", inactive: "Deactivated the facility" };
    f.status = input.status;
    f.version += 1;
    logActivity(f, v, labels[input.status], input.maintenanceNote);
    return { ...detail(v, f), bookingsInClosure };
  },

  async addFacilityEquipment(session, campId, facilityId, input) {
    await delay();
    const v = viewer(session, campId);
    requireManage(v);
    const f = findFacility(v, facilityId);
    if (input.status !== "available" && !input.note?.trim()) throw validation([{ field: "note", code: "note_required", message: "Say what's wrong so residents know before booking." }]);
    const e: Equipment = { id: newId("eq"), name: input.name.trim(), quantity: input.quantity, status: input.status, note: input.note?.trim() || undefined };
    f.equipment.push(e);
    f.version += 1;
    logActivity(f, v, "Added equipment", e.name);
    return e;
  },

  async updateFacilityEquipment(session, campId, facilityId, equipmentId, input) {
    await delay();
    const v = viewer(session, campId);
    requireManage(v);
    const f = findFacility(v, facilityId);
    const e = f.equipment.find((x) => x.id === equipmentId);
    if (!e) throw notFound();
    const next = { ...e, ...input };
    if (next.status !== "available" && !next.note?.trim()) throw validation([{ field: "note", code: "note_required", message: "Say what's wrong so residents know before booking." }]);
    Object.assign(e, next, { note: next.status === "available" ? next.note?.trim() || undefined : next.note });
    f.version += 1;
    logActivity(f, v, "Updated equipment", e.name);
    return e;
  },

  async deleteFacilityEquipment(session, campId, facilityId, equipmentId) {
    await delay();
    const v = viewer(session, campId);
    requireManage(v);
    const f = findFacility(v, facilityId);
    const e = f.equipment.find((x) => x.id === equipmentId);
    if (!e) throw notFound();
    f.equipment = f.equipment.filter((x) => x.id !== equipmentId);
    f.version += 1;
    logActivity(f, v, "Removed equipment", e.name);
  },

  async facilityActivity(session, campId, facilityId) {
    await delay();
    const v = viewer(session, campId);
    requireManage(v);
    const f = findFacility(v, facilityId);
    const items = db().activity.get(f.id) ?? [];
    return { items, total: items.length };
  },

  async facilityBlocks(session, campId) {
    await delay();
    const v = viewer(session, campId);
    requireManage(v);
    const t = today(campId);
    const items = db()
      .blocks.filter((b) => b.campId === campId && b.endDate >= t)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .map(toBlock);
    return { items, total: items.length };
  },

  async previewFacilityBlock(session, campId, input) {
    await delay();
    const v = viewer(session, campId);
    requireManage(v);
    tick();
    return { affectedBookings: affected(campId, input).map(toManaged) };
  },

  async createFacilityBlock(session, campId, input, key) {
    await delay();
    const v = viewer(session, campId);
    requireManage(v);
    return once(key, () => {
      if (!input.facilityIds.length) throw validation([{ field: "facilityIds", code: "required", message: "Pick at least one facility." }]);
      if (input.endDate < input.startDate) throw validation([{ field: "endDate", code: "invalid", message: "Pick a start date from today and an end date on or after it." }]);
      if (!input.allDay && (!input.from || !input.to || toMin(input.to) <= toMin(input.from))) throw validation([{ field: "to", code: "invalid", message: "End time must be after the start time." }]);
      if (input.reason === "other" && !input.note?.trim()) throw validation([{ field: "note", code: "required", message: "Describe the reason in up to 280 characters." }]);
      const hit = affected(campId, input);
      const same = hit.length === input.previewedBookingIds.length && hit.every((b) => input.previewedBookingIds.includes(b.id));
      if (!same || (hit.length && !input.cancelAffected))
        throw problem(409, "bookings_affected", "Bookings changed", "A booking was made while you were reviewing. Check the updated list.", { current: { affectedBookings: hit.map(toManaged) } });
      for (const b of hit) {
        b.status = "cancelled_by_camp";
        b.reason = input.messageToAffected?.trim() || input.note?.trim() || "The facility is blocked on this date.";
        b.version += 1;
        b.history.push({ status: "cancelled_by_camp", at: nowIso(), actor: { name: v.person.name }, reason: b.reason });
      }
      const block: StoredBlock = {
        id: newId("blk"),
        campId,
        facilityIds: input.facilityIds,
        startDate: input.startDate,
        endDate: input.endDate,
        allDay: input.allDay,
        from: input.allDay ? undefined : input.from,
        to: input.allDay ? undefined : input.to,
        reason: input.reason,
        note: input.note?.trim() || undefined,
        createdById: v.person.id,
        createdAt: nowIso(),
      };
      db().blocks.push(block);
      for (const id of input.facilityIds) {
        const f = db().facilities.find((x) => x.id === id);
        if (f) logActivity(f, v, "Blocked dates", `${block.startDate} to ${block.endDate}`);
      }
      return { ...toBlock(block), cancelledBookings: hit.length };
    });
  },

  async deleteFacilityBlock(session, campId, blockId) {
    await delay();
    const v = viewer(session, campId);
    requireManage(v);
    const b = db().blocks.find((x) => x.id === blockId && x.campId === campId);
    if (!b) throw notFound();
    db().blocks = db().blocks.filter((x) => x.id !== blockId);
  },
};

