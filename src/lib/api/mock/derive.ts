// Derivations the real API would compute server-side: memberships, access grants, today's agenda, headcount.

import "server-only";
import { featuresForPlan } from "@/lib/entitlements/plans";
import { addDaysToLocalDate, localDateInZone, zonedToUtc } from "@/lib/format/date";
import { committeeChairGrants, committeeMemberGrants, coordinatorAreaGrants, roleGrants, roleLabels } from "@/lib/permissions/keys";
import type { Access, PermissionGrant } from "@/lib/permissions/access";
import type { Camp, Headcount, Membership, TodayItem } from "../types";
import { liveStatusPlan } from "./seed/bus";
import type { SeedCamp, SeedPerson } from "./seed/people";
import { store } from "./store";

export function toMembership(camp: SeedCamp, person: SeedPerson): Membership | null {
  const m = person.memberships.find((x) => x.campId === camp.id);
  if (!m) return null;
  const labels = m.roles.filter((r) => r !== "guardian" || m.roles.length === 1).map((r) => roleLabels[r]);
  const household = m.householdId ? store().households.find((h) => h.id === m.householdId) : undefined;
  return {
    campId: camp.id,
    slug: camp.slug,
    name: camp.name,
    initials: camp.initials,
    brandColor: camp.brandColor,
    timeZone: camp.timeZone,
    currency: camp.currency,
    locale: camp.locale,
    plan: camp.plan,
    features: featuresForPlan(camp.plan),
    status: "active",
    membershipStatus: m.status ?? "active",
    roles: m.roles,
    roleLabel: labels.join(", "),
    ...(household ? { household: { id: household.id, houseNumber: household.houseNumber } } : {}),
  };
}

export function toCamp(membership: Membership): Camp {
  return { ...membership, headcountVisible: true };
}

export function deriveAccess(camp: SeedCamp, person: SeedPerson): Access {
  const m = person.memberships.find((x) => x.campId === camp.id);
  if (!m) throw new Error("not a member");
  const s = store();
  const permissions: PermissionGrant[] = [];
  const camp_ = { type: "camp" } as const;
  for (const role of m.roles) for (const key of roleGrants[role]) permissions.push({ key, scope: camp_ });
  for (const c of s.committees.filter((x) => x.campId === camp.id)) {
    const keys = c.chairId === person.id ? committeeChairGrants : c.memberIds.includes(person.id) ? committeeMemberGrants : [];
    for (const key of keys) permissions.push({ key, scope: { type: "committee", id: c.id } });
  }
  if (m.coordinatorArea) for (const key of coordinatorAreaGrants[m.coordinatorArea]) permissions.push({ key, scope: camp_ });
  const household = s.households.find((h) => h.id === m.householdId);
  if (household) {
    permissions.push({ key: "household.manage", scope: { type: "household", id: household.id } });
    if (household.busStatus === "enrolled") permissions.push({ key: "bus.participate", scope: camp_ });
  }
  for (const id of m.employerHouseholdIds ?? []) permissions.push({ key: "household.staff", scope: { type: "household", id } });
  return {
    roles: m.roles.map((role) => ({ role, scope: camp_ })),
    permissions,
    blocked: [],
    flags: { isVerifiedAdult: m.roles.includes("resident") && !m.unverified, isMinor: false },
    version: s.sequence,
  };
}

export function headcount(campId: string): Headcount {
  const hh = store().households.filter((h) => h.campId === campId && h.status === "active");
  const adults = hh.reduce((n, h) => n + h.adultIds.length, 0);
  const children = hh.reduce((n, h) => n + h.children.length, 0);
  return { activeResidents: adults + children, households: hh.length, adults, children, updatedAt: new Date().toISOString() };
}

/** Current bus status for a ride, derived from the time of day (the "timer" behind the simulated live feed). */
export function rideStatus(camp: SeedCamp, depart: string, direction: "am" | "pm", now = new Date()) {
  const today = localDateInZone(now, camp.timeZone);
  const departAt = new Date(zonedToUtc(today, depart, camp.timeZone)).getTime();
  const minutes = (now.getTime() - departAt) / 60_000;
  const reached = liveStatusPlan.filter((p) => p.direction === direction && minutes >= p.atOffsetMin);
  return reached.at(-1)?.status;
}

export function todayFor(camp: SeedCamp, person: SeedPerson, base: string): TodayItem[] {
  const s = store();
  const tz = camp.timeZone;
  const today = localDateInZone(new Date(), tz);
  const at = (dayOffset: number, time: string) => zonedToUtc(addDaysToLocalDate(today, dayOffset), time, tz);
  const m = person.memberships.find((x) => x.campId === camp.id);
  const household = s.households.find((h) => h.id === m?.householdId);
  const items: TodayItem[] = [];

  if (household?.busStatus === "enrolled") {
    const childIds = new Set(household.children.map((c) => c.id));
    for (const ride of s.rides) {
      const riders = ride.riderIds.filter((id) => childIds.has(id));
      if (!riders.length) continue;
      const bus = s.buses.find((b) => b.id === ride.busId);
      items.push({
        id: ride.id,
        kind: "bus",
        busId: ride.busId,
        title: ride.direction === "am" ? `${bus?.name} to school` : `${bus?.name} home`,
        start: at(0, ride.depart),
        end: at(0, ride.arrive),
        href: `${base}/bus`,
        liveStatus: rideStatus(camp, ride.depart, ride.direction),
      });
    }
  }
  for (const shift of s.shifts.filter((x) => x.dayOffset === 0 && x.volunteerIds.includes(person.id))) {
    const bus = s.buses.find((b) => b.id === shift.busId);
    items.push({
      id: shift.id,
      kind: "duty",
      title: `${bus?.name} ${shift.direction === "am" ? "morning" : "afternoon"} duty`,
      start: at(0, shift.start),
      end: at(0, shift.end),
      href: `${base}/bus`,
    });
  }
  for (const mtg of s.meetings.filter((x) => x.campId === camp.id && x.dayOffset === 0 && x.attendeeIds.includes(person.id))) {
    items.push({ id: mtg.id, kind: "meeting", title: mtg.title, start: at(0, mtg.start), end: at(0, mtg.end), href: `${base}/committees` });
  }
  for (const evt of s.events.filter((x) => x.campId === camp.id && x.dayOffset === 0 && x.status === "published")) {
    items.push({ id: evt.id, kind: "event", title: evt.title, start: at(0, evt.start), end: at(0, evt.end), href: `${base}/events` });
  }
  for (const req of s.maintenanceRequests.filter((x) => x.campId === camp.id && x.visit?.dayOffset === 0)) {
    const visible = req.householdId === household?.id || req.crewId === person.id;
    if (visible && req.visit)
      items.push({
        id: req.id,
        kind: "maintenance",
        title: `${req.category} visit`,
        start: at(0, req.visit.start),
        end: at(0, req.visit.end),
        href: `${base}/maintenance`,
      });
  }
  return items.sort((a, b) => a.start.localeCompare(b.start));
}
