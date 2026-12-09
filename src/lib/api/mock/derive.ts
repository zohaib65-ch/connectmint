// Derivations the real API would compute server-side: memberships, access grants, today's agenda, headcount.

import "server-only";
import { featuresForPlan } from "@/lib/entitlements/plans";
import { addDaysToLocalDate, localDateInZone, zonedToUtc } from "@/lib/format/date";
import {
  busAssistantGrants,
  committeeChairGrants,
  committeeMemberGrants,
  coordinatorAreaGrants,
  roleGrants,
  roleLabels,
} from "@/lib/permissions/keys";
import type { Access, PermissionGrant } from "@/lib/permissions/access";
import type { Camp, Headcount, Membership, TodayItem } from "../types";
import { seedCommittees, seedMembers } from "@/demo-data/committees";
import { liveStatusPlan } from "@/demo-data/bus";
import type { SeedCamp, SeedPerson } from "@/demo-data/people";
import { store } from "./store";
import { campStatusOf, effectiveFeatures, memberKey, overrides, roleKeysIn } from "./overrides";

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
    features: effectiveFeatures(camp.id, featuresForPlan(camp.plan)),
    status: campStatusOf(camp.id).status,
    ...(overrides().logos.get(camp.id) ? { logoUrl: overrides().logos.get(camp.id) } : {}),
    membershipStatus: m.status ?? "active",
    roles: m.roles,
    roleLabel: labels.join(", "),
    ...(household ? { household: { id: household.id, houseNumber: household.houseNumber } } : {}),
  };
}

export function toCamp(membership: Membership): Camp {
  const grace = campStatusOf(membership.campId).graceEndsAt;
  return { ...membership, ...(grace ? { graceEndsAt: grace } : {}), headcountVisible: true };
}

export function deriveAccess(camp: SeedCamp, person: SeedPerson): Access {
  const m = person.memberships.find((x) => x.campId === camp.id);
  if (!m) throw new Error("not a member");
  const s = store();
  const permissions: PermissionGrant[] = [];
  const camp_ = { type: "camp" } as const;
  for (const role of m.roles) for (const key of roleKeysIn(camp.id, role, roleGrants[role])) permissions.push({ key, scope: camp_ });
  for (const c of s.committees.filter((x) => x.campId === camp.id)) {
    const keys = c.chairId === person.id ? committeeChairGrants : c.memberIds.includes(person.id) ? committeeMemberGrants : [];
    for (const key of keys) permissions.push({ key, scope: { type: "committee", id: c.id } });
  }
  // Committee treasurers and co-chairs (committees seed) and chair-granted members can raise finance requests.
  const financeCommittees = new Set(m.financeRequestCommitteeIds ?? []);
  for (const x of seedMembers) {
    const inCamp = seedCommittees.some((c) => c.id === x.committeeId && c.campId === camp.id);
    if (inCamp && x.personId === person.id && (x.role === "treasurer" || x.role === "co_chair")) financeCommittees.add(x.committeeId);
  }
  for (const id of financeCommittees)
    if (!permissions.some((g) => g.key === "finance.request" && g.scope.type === "committee" && g.scope.id === id))
      permissions.push({ key: "finance.request", scope: { type: "committee", id } });
  // Batch 10: once ADM-13…15 change a person's delegations, their delegated keys replace the seed's area grants.
  const delegated = overrides().delegatedKeys.get(memberKey(camp.id, person.id));
  if (delegated) {
    for (const key of delegated)
      if (!permissions.some((g) => g.key === key && g.scope.type === "camp")) permissions.push({ key, scope: camp_ });
    if (!delegated.length)
      for (let i = permissions.length - 1; i >= 0; i--) if (permissions[i]?.key === "coordinator.access") permissions.splice(i, 1);
  } else if (m.coordinatorArea)
    for (const key of m.coordinatorArea === "bus" && m.busAssistant ? busAssistantGrants : coordinatorAreaGrants[m.coordinatorArea])
      permissions.push({ key, scope: camp_ });
  for (const id of m.busIds ?? []) permissions.push({ key: "bus.operate", scope: { type: "bus", id } });
  const household = s.households.find((h) => h.id === m.householdId);
  if (household) {
    permissions.push({ key: "household.manage", scope: { type: "household", id: household.id } });
    if (household.busStatus === "enrolled") permissions.push({ key: "bus.participate", scope: camp_ });
    // Guardians who haven't decided yet can open enrollment (BUS-02) only; declined and private-transport
    // households get no bus key, so Bus stays hidden and they reach BUS-02 only through My household.
    if (household.busStatus === "eligible_undecided" && m.roles.includes("guardian")) permissions.push({ key: "bus.enroll", scope: camp_ });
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

/** Bus, duty and maintenance items for today. Meetings and events are added by the caller from their domains (see mock/index.ts). */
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
