// Mock logic for the core Home, notice and notification endpoints (HOME-01, HOME-02, NTF-01). The core mock
// (src/lib/api/mock/index.ts) delegates here so the seed and state for these screens live with this domain.

import "server-only";
import { addDaysToLocalDate, localDateInZone, zonedToUtc } from "@/lib/format/date";
import { sectionById, type SectionId } from "@/lib/permissions/sections";
import type { Access } from "@/lib/permissions/access";
import { conflict, notFound } from "../../errors";
import { defineDomainStore } from "../../mock/core";
import type { SeedCamp, SeedPerson } from "@/demo-data/people";
import { emit, store } from "../../mock/store";
import { publishedEvents } from "../events/mock";
import type { AppNotification, MuteDuration, Notice, NoticeDetail, NoticeRsvpResult, QuickLink, Upcoming } from "../../types";
import { calendarSeed, seedNotices, seedNotifications, simulatedNotification, type SeedNotice, type SeedNotification } from "@/demo-data/calendar";

const homeDb = defineDomainStore("home", () => ({
  createdAt: Date.now(),
  notices: structuredClone(seedNotices),
  notifications: structuredClone(seedNotifications) as SeedNotification[],
  /** noticeId → personId → read time */
  noticeReads: new Map<string, Map<string, string>>(),
  /** `${noticeId}:${personId}` → response */
  rsvps: new Map<string, { response: "going" | "not_going"; respondedAt: string }>(),
  /** Idempotency-Key → result */
  idempotency: new Map<string, NoticeRsvpResult>(),
  mutes: [] as { id: string; personId: string; target: string; until: string | null }[],
  /** People who already got the simulated live notification. */
  simulated: new Set<string>(),
  sequence: 0,
}));

export const resetHomeDbForTests = () => homeDb();

function householdOf(camp: SeedCamp, person: SeedPerson) {
  const m = person.memberships.find((x) => x.campId === camp.id);
  return store().households.find((h) => h.id === m?.householdId);
}

/** Households with a child riding the bus (and bus volunteers on it). */
function ridesBus(camp: SeedCamp, person: SeedPerson, busId: string): boolean {
  const s = store();
  const household = householdOf(camp, person);
  const childIds = new Set(household?.busStatus === "enrolled" ? household.children.map((c) => c.id) : []);
  const rides = s.rides.some((r) => r.busId === busId && r.riderIds.some((id) => childIds.has(id)));
  const volunteers = [...s.shifts, ...calendarSeed.shifts].some((x) => x.busId === busId && x.volunteerIds.includes(person.id));
  return rides || volunteers;
}

function inAudience(camp: SeedCamp, person: SeedPerson, n: SeedNotice): boolean {
  if (n.campId !== camp.id) return false;
  if (n.audience.type === "camp") return true;
  if (n.audience.type === "bus") return ridesBus(camp, person, n.audience.busId);
  const household = householdOf(camp, person);
  return !!household && n.audience.ids.includes(household.id);
}

const rank = { emergency: 0, urgent: 1, official: 2, standard: 2 } as const;

function rsvpOf(n: SeedNotice, personId: string) {
  if (!n.rsvp) return undefined;
  const db = homeDb();
  const mine = db.rsvps.get(`${n.id}:${personId}`);
  const others = [...db.rsvps.entries()].filter(([k, v]) => k.startsWith(`${n.id}:`) && v.response === "going").length;
  return {
    enabled: true,
    myResponse: mine?.response,
    deadline: new Date(db.createdAt + n.rsvp.deadlineInMinutes * 60_000).toISOString(),
    goingCount: n.rsvp.goingCount + others,
  };
}

function toNotice(n: SeedNotice, person: SeedPerson, base: string): Notice {
  const db = homeDb();
  const now = db.createdAt;
  const rsvp = rsvpOf(n, person.id);
  return {
    id: n.id,
    source: n.source,
    kind: n.kind,
    title: n.title,
    excerpt: n.body.split("\n")[0] ?? "",
    author: n.author,
    publishedAt: new Date(now - n.hoursAgo * 3_600_000).toISOString(),
    expiresAt: n.expiresInHours ? new Date(now + n.expiresInHours * 3_600_000).toISOString() : undefined,
    href: `${base}/notices/${n.id}`,
    rsvp: rsvp ? { enabled: rsvp.enabled, myResponse: rsvp.myResponse, deadline: rsvp.deadline } : undefined,
    readAt: db.noticeReads.get(n.id)?.get(person.id),
  };
}

/** GET …/notices: emergency, urgent, then newest; never another audience's notices (tests 21, 41). */
export function noticesFor(camp: SeedCamp, person: SeedPerson): Notice[] {
  const base = `/c/${camp.slug}`;
  const nowMs = Date.now();
  return homeDb()
    .notices.filter((n) => inAudience(camp, person, n))
    .map((n) => toNotice(n, person, base))
    .filter((n) => !n.expiresAt || Date.parse(n.expiresAt) > nowMs)
    .sort((a, b) => rank[a.kind] - rank[b.kind] || b.publishedAt.localeCompare(a.publishedAt));
}

function findVisible(camp: SeedCamp, person: SeedPerson, noticeId: string): SeedNotice {
  const n = homeDb().notices.find((x) => x.id === noticeId);
  if (!n || !inAudience(camp, person, n)) throw notFound();
  return n;
}

export function noticeDetail(camp: SeedCamp, person: SeedPerson, noticeId: string): NoticeDetail {
  const n = findVisible(camp, person, noticeId);
  const { excerpt: _excerpt, href: _href, ...rest } = toNotice(n, person, `/c/${camp.slug}`);
  void _excerpt;
  void _href;
  const evt = n.eventId ? store().events.find((e) => e.id === n.eventId && e.campId === camp.id) : undefined;
  const today = localDateInZone(new Date(), camp.timeZone);
  return {
    ...rest,
    rsvp: rsvpOf(n, person.id),
    body: n.body,
    attachments: n.attachments ?? [],
    eventId: n.eventId,
    event: evt
      ? {
          id: evt.id,
          title: evt.title,
          startsAt: zonedToUtc(addDaysToLocalDate(today, evt.dayOffset), evt.start, camp.timeZone),
          endsAt: zonedToUtc(addDaysToLocalDate(today, evt.dayOffset), evt.end, camp.timeZone),
          venue: evt.venue,
          going: evt.going,
          capacity: evt.capacity,
        }
      : undefined,
  };
}

export function markNoticeRead(camp: SeedCamp, person: SeedPerson, noticeId: string): void {
  const n = findVisible(camp, person, noticeId);
  const reads = homeDb().noticeReads.get(n.id) ?? new Map<string, string>();
  if (!reads.has(person.id)) reads.set(person.id, new Date().toISOString());
  homeDb().noticeReads.set(n.id, reads);
}

export function rsvpNotice(
  camp: SeedCamp,
  person: SeedPerson,
  noticeId: string,
  response: "going" | "not_going",
  key: string,
): NoticeRsvpResult {
  const db = homeDb();
  const replay = db.idempotency.get(key);
  if (replay) return replay;
  const n = findVisible(camp, person, noticeId);
  const rsvp = rsvpOf(n, person.id);
  if (!rsvp) throw conflict("rsvp_not_enabled", "This notice doesn't take replies.");
  if (rsvp.deadline && Date.parse(rsvp.deadline) <= Date.now()) throw conflict("rsvp_closed", "Replies for this notice have closed.");
  const respondedAt = new Date().toISOString();
  db.rsvps.set(`${n.id}:${person.id}`, { response, respondedAt });
  const result = { response, respondedAt, goingCount: rsvpOf(n, person.id)?.goingCount };
  db.idempotency.set(key, result);
  return result;
}

// ---- Notifications ----

function canSee(camp: SeedCamp, person: SeedPerson, n: SeedNotification): boolean {
  if (n.campId !== camp.id) return false;
  if (n.busId) return ridesBus(camp, person, n.busId);
  return n.userIds.includes("*") || n.userIds.includes(person.id);
}

/** The domain's notifications for a person, in the core AppNotification shape (merged by the core mock). */
export function extraNotifications(camp: SeedCamp, person: SeedPerson, coreRead: (id: string) => boolean): AppNotification[] {
  const db = homeDb();
  const muted = new Set(
    db.mutes.filter((m) => m.personId === person.id && (!m.until || Date.parse(m.until) > Date.now())).map((m) => m.target),
  );
  return db.notifications
    .filter((n) => canSee(camp, person, n) && !(n.muteTarget && muted.has(`${n.muteTarget.type}:${n.muteTarget.id}`)))
    .map((n) => ({
      id: n.id,
      category: n.category,
      title: n.title,
      body: n.body,
      createdAt: new Date(db.createdAt - n.minutesAgo * 60_000).toISOString(),
      read: !!n.read || coreRead(n.id),
      urgent: n.urgent,
      deepLink: n.deepLink,
      muteTarget: n.category === "safety" ? undefined : n.muteTarget,
    }));
}

/** Seed notifications from the core store get mute targets where they have one. */
export function coreMuteTarget(category: string): AppNotification["muteTarget"] {
  return category === "bus" ? { type: "bus", id: "bus_2", label: "Bus 2" } : undefined;
}

/**
 * Mock real-time: the first time someone opens the centre, a new notification arrives 12 seconds later on
 * user:{id}, so the "New notifications" pill and the bell count can be seen working.
 */
export function scheduleSimulatedNotification(camp: SeedCamp, person: SeedPerson): void {
  const db = homeDb();
  const key = `${camp.id}:${person.id}`;
  if (db.simulated.has(key) || process.env.NODE_ENV === "test") return;
  db.simulated.add(key);
  setTimeout(() => {
    const live = homeDb();
    live.sequence += 1;
    const n: SeedNotification = {
      id: `nlive_${person.id}_${live.sequence}`,
      campId: camp.id,
      userIds: [person.id],
      ...simulatedNotification,
      minutesAgo: (live.createdAt - Date.now()) / 60_000,
    };
    live.notifications.push(n);
    emit(camp.id, {
      topic: `user:${person.id}`,
      type: "notification.created",
      occurredAt: new Date().toISOString(),
      data: { id: n.id, category: n.category, title: n.title, body: n.body, urgent: n.urgent, deepLink: n.deepLink },
    });
  }, 12_000);
}

export function emitUnread(campId: string, personId: string, unreadCount: number): void {
  emit(campId, { topic: `user:${personId}`, type: "notifications.read", occurredAt: new Date().toISOString(), data: { unreadCount } });
}

const muteMs: Record<MuteDuration, number | null> = { "8h": 8 * 3_600_000, "1w": 7 * 86_400_000, forever: null };

export function muteFor(
  camp: SeedCamp,
  person: SeedPerson,
  visible: AppNotification[],
  input: { notificationId: string; duration: MuteDuration },
) {
  const n = visible.find((x) => x.id === input.notificationId);
  if (!n) throw notFound();
  const seeded = homeDb().notifications.find((x) => x.id === n.id);
  if (n.category === "safety" || seeded?.safetyLocked) throw conflict("safety_unmutable", "Safety alerts can't be muted.");
  if (!n.muteTarget) throw conflict("not_mutable", "This notification can't be muted.");
  const ms = muteMs[input.duration];
  const mute = {
    id: `mute_${homeDb().mutes.length + 1}`,
    personId: person.id,
    target: `${n.muteTarget.type}:${n.muteTarget.id}`,
    until: ms === null ? null : new Date(Date.now() + ms).toISOString(),
  };
  homeDb().mutes.push(mute);
  void camp;
  return { id: mute.id, label: n.muteTarget.label, until: mute.until };
}

// ---- Home summary pieces ----

/** Home "Quick access" tiles (client design), in this order. Only the ones the caller can open are returned. */
const quickAccess: { id: SectionId; label: string }[] = [
  { id: "bus", label: "Bus duty" },
  { id: "home-connect", label: "Household" },
  { id: "guide", label: "Camp guide" },
  { id: "map", label: "Camp map" },
  { id: "directory", label: "Directory" },
  { id: "wall", label: "Social wall" },
  { id: "groups", label: "Groups" },
  { id: "committees", label: "Committees" },
];

/** Role-aware shortcuts from the same sections registry as the navigation (access and plan both apply). */
export function quickLinksFor(camp: SeedCamp, access: Access, features: readonly string[]): QuickLink[] {
  const base = `/c/${camp.slug}`;
  return quickAccess.flatMap(({ id, label }) => {
    const s = sectionById(id);
    if (!s.allowed(access) || (s.feature && !features.includes(s.feature))) return [];
    return [{ key: id, label, href: `${base}/${id}`, icon: s.icon }];
  });
}

/** GET …/me/upcoming: obligations in the next `days`, then the next 3 events. */
export function upcomingFor(camp: SeedCamp, person: SeedPerson, days: number): Upcoming {
  const s = store();
  const tz = camp.timeZone;
  const base = `/c/${camp.slug}`;
  const today = localDateInZone(new Date(), tz);
  const at = (offset: number, time: string) => zonedToUtc(addDaysToLocalDate(today, offset), time, tz);
  const nowIso = new Date().toISOString();
  const within = (offset: number) => offset >= 0 && offset <= days;
  const obligations: Upcoming["obligations"] = [];
  const household = householdOf(camp, person);

  const busIds = new Set(s.buses.filter((b) => b.campId === camp.id).map((b) => b.id));
  for (const shift of [...s.shifts, ...calendarSeed.shifts]) {
    if (!busIds.has(shift.busId) || !shift.volunteerIds.includes(person.id) || !within(shift.dayOffset)) continue;
    const bus = s.buses.find((b) => b.id === shift.busId);
    obligations.push({
      id: shift.id,
      kind: "duty_shift",
      title: `${bus?.name} ${shift.direction === "am" ? "morning" : "afternoon"} duty`,
      at: at(shift.dayOffset, shift.start),
      href: `${base}/bus`,
      status: "scheduled",
    });
  }
  const committees = s.committees.filter((c) => c.campId === camp.id && c.memberIds.includes(person.id)).map((c) => c.id);
  for (const m of s.meetings.filter((x) => x.campId === camp.id && x.attendeeIds.includes(person.id) && within(x.dayOffset)))
    obligations.push({
      id: m.id,
      kind: "meeting",
      title: m.title,
      at: at(m.dayOffset, m.start),
      href: `${base}/committees`,
      status: "scheduled",
    });
  for (const m of calendarSeed.meetings.filter((x) => x.campId === camp.id && committees.includes(x.committeeId) && within(x.dayOffset)))
    obligations.push({
      id: m.id,
      kind: "meeting",
      title: m.title,
      at: at(m.dayOffset, m.start),
      href: `${base}/committees`,
      status: "scheduled",
    });
  for (const n of noticesFor(camp, person))
    if (n.rsvp?.enabled && !n.rsvp.myResponse && n.rsvp.deadline && n.rsvp.deadline > nowIso)
      obligations.push({
        id: `rsvp_${n.id}`,
        kind: "rsvp_deadline",
        title: `Reply: ${n.title}`,
        at: n.rsvp.deadline,
        href: n.href,
        status: "pending",
      });
  for (const r of s.maintenanceRequests.filter((x) => x.campId === camp.id && x.visit && within(x.visit.dayOffset)))
    if (r.visit && (r.householdId === household?.id || r.crewId === person.id))
      obligations.push({
        id: r.id,
        kind: "maintenance_visit",
        title: `${r.category} visit`,
        at: at(r.visit.dayOffset, r.visit.start),
        href: `${base}/maintenance`,
        status: "assigned",
      });

  const horizon = new Date(Date.now() + (days + 1) * 86_400_000).toISOString();
  const events = publishedEvents(camp.id)
    .filter((e) => e.endsAt > nowIso && e.startsAt < horizon)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .slice(0, 3)
    .map((e) => ({
      id: e.id,
      title: e.title,
      startAt: e.startsAt,
      endAt: e.endsAt,
      venue: e.venue,
      official: e.official,
      going: e.going,
      capacity: e.capacity,
      myRsvp: household && e.householdIds.includes(household.id) ? ("registered" as const) : undefined,
      href: `${base}/events/${e.id}`,
    }));
  return {
    obligations: obligations.filter((o) => o.at > nowIso || o.kind === "rsvp_deadline").sort((a, b) => a.at.localeCompare(b.at)),
    events,
  };
}
