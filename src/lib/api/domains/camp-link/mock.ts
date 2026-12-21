// CampConnect integration mock (M3 Batch 4). The connection lives here, keyed by household. `sharedItems` is the only
// path from a household to the camp: it builds the camp's view from the approved share keys alone, so anything not
// approved (and anything never shareable: conversations, payroll, staff documents, grocery and spending records)
// cannot reach the camp. The coordination view is the household's own planning screen and stays private to it.

import "server-only";
import { conflict, forbidden, notFound, validation } from "../../errors";
import { defineDomainStore, delay } from "../../mock/core";
import { store } from "../../mock/store";
import type { Session } from "../../contract";
import { seedCampLinks } from "@/demo-data/camp-link";
import { calendarSeed } from "@/demo-data/calendar";
import { addDaysToLocalDate, localDateInZone } from "@/lib/format/date";
import { hcDb, leaveOn, personName, scheduleOn } from "../home-connect/mock-shared";
import { checkVersion, householdsDb, isLite, need, who, type Who } from "../households/mock";
import type { CampLinkApi } from "./contract";
import type { CampLink, CampShareKey, CommunityEvent, LinkCamp, SharedCalendarItem } from "./types";

type StoredLink = { householdId: string; campId: string; personId: string; connectedOn: string; shares: CampShareKey[]; version: number; history: CampLink["history"] };

const KEYS: CampShareKey[] = ["staff_schedule_times", "staff_names", "staff_leave"];

function build() {
  const links = new Map<string, StoredLink>();
  for (const l of seedCampLinks) {
    const tz = householdsDb().households.get(l.householdId)?.timeZone ?? "UTC";
    const on = addDaysToLocalDate(localDateInZone(new Date(), tz), l.connectedD);
    links.set(l.householdId, {
      householdId: l.householdId,
      campId: l.campId,
      personId: l.personId,
      connectedOn: on,
      shares: [...l.shares],
      version: 1,
      history: [{ id: `${l.householdId}_cl1`, at: new Date(`${on}T09:00:00Z`).toISOString(), actor: personName(l.personId), action: "Connected to the camp account; shares staff working times only" }],
    });
  }
  return { links, idempotency: new Map<string, unknown>(), seq: 0 };
}
export const linkDb = defineDomainStore("camp-link", build);

/** Camps where this person is an active resident, with their house number. */
function residentCamps(personId: string): LinkCamp[] {
  const s = store();
  const p = s.people.find((x) => x.id === personId);
  return (p?.memberships ?? [])
    .filter((m) => m.roles.includes("resident") && m.householdId)
    .flatMap((m) => {
      const camp = s.camps.find((c) => c.id === m.campId);
      const house = s.households.find((h) => h.id === m.householdId);
      return camp && house ? [{ campId: camp.id, name: camp.name, slug: camp.slug, houseNumber: house.houseNumber }] : [];
    });
}
function campOf(campId: string, personId: string): LinkCamp | undefined {
  const own = residentCamps(personId).find((c) => c.campId === campId);
  if (own) return own;
  const camp = store().camps.find((c) => c.id === campId);
  return camp ? { campId: camp.id, name: camp.name, slug: camp.slug, houseNumber: "" } : undefined;
}

function linkWho(session: Session, householdId: string) {
  const w = who(session, householdId);
  if (isLite(w.h)) throw conflict("camp_household", "This household already belongs to a camp: HomeConnect Lite shares with it directly.");
  return w;
}
function manager(w: Who, campId: string) {
  need(w, "members.manage");
  if (!residentCamps(w.person.id).some((c) => c.campId === campId)) throw forbidden("Only a resident of that camp can connect this household to it.");
}

function normalise(shares: CampShareKey[]): CampShareKey[] {
  if (!Array.isArray(shares) || shares.some((k) => !KEYS.includes(k))) throw validation([{ field: "shares", code: "invalid", message: "Choose from the calendar items listed." }]);
  const set = new Set(shares);
  if ((set.has("staff_names") || set.has("staff_leave")) && !set.has("staff_schedule_times")) throw validation([{ field: "shares", code: "needs_times", message: "Share working times first: names and leave are shown on those times." }]);
  return KEYS.filter((k) => set.has(k));
}

const staffOf = (householdId: string, today: string) =>
  [...hcDb().staff.values()].filter((s) => s.householdId === householdId && s.status === "active" && (!s.employment.endDate || s.employment.endDate > today) && s.employment.startDate <= addDaysToLocalDate(today, 14));

/** Exactly what the camp receives for the next 14 days, built from the approved keys and nothing else. */
function sharedItems(l: StoredLink, today: string): SharedCalendarItem[] {
  if (!l.shares.includes("staff_schedule_times")) return [];
  const out: SharedCalendarItem[] = [];
  const staff = staffOf(l.householdId, today);
  for (let i = 0; i < 14; i++) {
    const date = addDaysToLocalDate(today, i);
    for (const s of staff) {
      const shift = scheduleOn(s.schedule, date);
      if (!shift) continue;
      const away = leaveOn(l.householdId, s.personId ?? s.id, date)?.status === "approved";
      const who = l.shares.includes("staff_names") ? s.name.split(" ")[0] : "Household staff";
      if (away) {
        if (l.shares.includes("staff_leave")) out.push({ date, title: `${who} away`, kind: "staff_leave" });
        continue;
      }
      out.push({ date, start: shift.start, end: shift.end, title: `${who} working`, kind: "staff_shift" });
    }
  }
  return out;
}

function toLink(w: Who): CampLink {
  const l = linkDb().links.get(w.h.id);
  const eligible = residentCamps(w.person.id);
  const camp = l ? campOf(l.campId, l.personId) : undefined;
  return {
    connection: l && camp ? { camp, connectedBy: personName(l.personId), connectedOn: l.connectedOn, shares: [...l.shares], version: l.version } : null,
    eligibleCamps: eligible,
    canManage: w.perms.includes("members.manage") && (l ? eligible.some((c) => c.campId === l.campId) : eligible.length > 0),
    preview: l ? sharedItems(l, w.today) : [],
    history: l?.history ?? [],
  };
}

function communityEvents(campId: string, tz: string, from: string, to: string): Map<string, CommunityEvent[]> {
  const today = localDateInZone(new Date(), tz);
  const out = new Map<string, CommunityEvent[]>();
  const add = (date: string, e: CommunityEvent) => {
    if (date < from || date > to) return;
    out.set(date, [...(out.get(date) ?? []), e]);
  };
  for (const e of calendarSeed.events.filter((x) => x.campId === campId))
    for (let d = e.dayOffset; d <= e.endDayOffset; d++) add(addDaysToLocalDate(today, d), { id: e.id, title: e.title, kind: "event", start: d === e.dayOffset ? e.start : undefined, end: d === e.endDayOffset ? e.end : undefined, allDay: e.dayOffset !== e.endDayOffset, venue: e.venue });
  for (const m of calendarSeed.meetings.filter((x) => x.campId === campId)) add(addDaysToLocalDate(today, m.dayOffset), { id: m.id, title: m.title, kind: "meeting", start: m.start, end: m.end, allDay: false });
  for (const s of calendarSeed.school.filter((x) => x.campId === campId))
    for (let d = s.dayOffset; d <= s.endDayOffset; d++) add(addDaysToLocalDate(today, d), { id: s.id, title: s.title, kind: "school", allDay: true });
  return out;
}

const overlaps = (a: { start: string; end: string }, b: CommunityEvent) => b.allDay || (b.start !== undefined && b.end !== undefined ? a.start < b.end && b.start < a.end : true);

export const campLinkMock: CampLinkApi = {
  async campLink(session, householdId) {
    await delay();
    return toLink(linkWho(session, householdId));
  },

  async connectCamp(session, householdId, campId, shares, key) {
    await delay();
    const w = linkWho(session, householdId);
    manager(w, campId);
    const clean = normalise(shares);
    const db = linkDb();
    if (db.idempotency.has(key)) return db.idempotency.get(key) as CampLink;
    if (db.links.has(w.h.id)) throw conflict("already_connected", "This household is already connected. Disconnect it first to connect another camp.");
    db.links.set(w.h.id, {
      householdId: w.h.id,
      campId,
      personId: w.person.id,
      connectedOn: w.today,
      shares: clean,
      version: 1,
      history: [{ id: `${w.h.id}_cl${++db.seq}`, at: new Date().toISOString(), actor: w.person.name, action: clean.length ? `Connected; shares ${clean.length} calendar item type${clean.length === 1 ? "" : "s"}` : "Connected; nothing shared yet" }],
    });
    const r = toLink(w);
    db.idempotency.set(key, r);
    return r;
  },

  async setCampShares(session, householdId, shares, version) {
    await delay();
    const w = linkWho(session, householdId);
    const l = linkDb().links.get(w.h.id);
    if (!l) throw notFound();
    manager(w, l.campId);
    checkVersion(l.version, version);
    const clean = normalise(shares);
    const added = clean.filter((k) => !l.shares.includes(k)).length;
    const removed = l.shares.filter((k) => !clean.includes(k)).length;
    l.shares = clean;
    l.version++;
    l.history.unshift({ id: `${w.h.id}_cl${++linkDb().seq}`, at: new Date().toISOString(), actor: w.person.name, action: `Sharing changed: ${added} added, ${removed} removed` });
    return toLink(w);
  },

  async disconnectCamp(session, householdId, version) {
    await delay();
    const w = linkWho(session, householdId);
    const l = linkDb().links.get(w.h.id);
    if (!l) throw notFound();
    manager(w, l.campId);
    checkVersion(l.version, version);
    linkDb().links.delete(w.h.id);
    return toLink(w);
  },

  async campCoordination(session, householdId, from) {
    await delay();
    const w = linkWho(session, householdId);
    need(w, "staff.manage");
    const l = linkDb().links.get(w.h.id);
    if (!l) throw conflict("not_connected", "Connect this household to your camp account to see community events here.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) throw validation([{ field: "from", code: "invalid", message: "Choose a start date." }]);
    const to = addDaysToLocalDate(from, 13);
    const campTz = store().camps.find((c) => c.id === l.campId)?.timeZone ?? w.h.timeZone;
    const events = communityEvents(l.campId, campTz, from, to);
    const staff = staffOf(w.h.id, w.today);
    let clashCount = 0;
    const days = Array.from({ length: 14 }, (_, i) => {
      const date = addDaysToLocalDate(from, i);
      const evs = (events.get(date) ?? []).sort((a, b) => (a.start ?? "").localeCompare(b.start ?? ""));
      const shifts = staff.flatMap((s) => {
        const shift = scheduleOn(s.schedule, date);
        if (!shift) return [];
        const onLeave = leaveOn(w.h.id, s.personId ?? s.id, date)?.status === "approved";
        const clashes = onLeave ? [] : evs.filter((e) => overlaps(shift, e)).map((e) => e.title);
        clashCount += clashes.length ? 1 : 0;
        return [{ staffId: s.id, staffName: s.name, start: shift.start, end: shift.end, onLeave, clashes }];
      });
      return { date, shifts, events: evs };
    });
    return { camp: campOf(l.campId, l.personId)!, from, to, days, clashCount };
  },
};
