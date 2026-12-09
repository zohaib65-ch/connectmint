// Permission keys granted by each role. The API is the source of truth (it returns grants in /me/access);
// the mock adapter derives grants from this table so both modes expose the same keys.

import type { RoleKey } from "@/lib/api/types";

export const roleLabels: Record<RoleKey, string> = {
  resident: "Resident",
  guardian: "Guardian",
  committee_member: "Committee member",
  committee_chair: "Committee chair",
  finance_officer: "Finance officer",
  camp_admin: "Camp admin",
  coordinator: "Coordinator",
  bus_volunteer: "Bus volunteer",
  bus_personnel: "Bus personnel",
  household_staff: "Household staff",
  maintenance_crew: "Maintenance crew",
  platform_admin: "Platform admin",
};

/** Camp-wide keys per role. Scoped keys (committee, household, bus) are added with their scope by the adapter. */
export const roleGrants: Record<RoleKey, string[]> = {
  resident: [
    "home.view",
    "directory.view",
    "wall.post",
    "groups.create",
    "events.rsvp",
    "guide.view",
    "map.view",
    "maintenance.request",
    "feedback.submit",
    "facilities.book",
    "school.view",
    "rewards.view",
    "marketplace.view",
    "messages.send",
    "committees.view",
    "documents.view",
  ],
  guardian: ["children.manage"],
  committee_member: [],
  committee_chair: [],
  finance_officer: ["finance.view", "finance.approve", "finance.allocate", "finance.audit"],
  camp_admin: [
    "admin.access",
    "members.manage",
    "branding.manage",
    "content.manage",
    "facility.manage",
    "moderation.manage",
    "maintenance.manage",
    "delegations.manage",
    "billing.manage",
    "committee.create",
    "notices.send",
    "finance.view",
    "reports.view",
    "documents.manage",
    "rewards.manage",
    "feedback.manage",
  ],
  coordinator: ["coordinator.access"],
  bus_volunteer: ["bus.shift.claim"],
  // Scoped `bus.operate` grants (manifest and live status for their buses) are added per bus by the adapter.
  bus_personnel: [],
  household_staff: ["staff.workspace"],
  maintenance_crew: ["crew.workspace"],
  platform_admin: ["platform.access"],
};

/** Committee-scoped keys for chairs and members. */
export const committeeChairGrants = ["committee.manage", "event.create", "finance.request", "documents.manage", "reports.view"];
export const committeeMemberGrants = ["committee.view", "event.create"];

/** Coordinator delegation areas and their full-control keys. */
export const coordinatorAreaGrants: Record<"social" | "children" | "bus" | "maintenance" | "moderation" | "facilities", string[]> = {
  maintenance: ["maintenance.manage"],
  facilities: ["facility.manage"],
  moderation: ["moderation.manage"],
  social: ["event.create", "event.publish", "members.manage", "calendar.manage", "notices.send", "documents.manage", "reports.view"],
  children: ["committee.manage", "event.create", "notices.send", "documents.manage"],
  bus: ["bus.coordinate", "bus.term.manage", "bus.shift.assign", "bus.approve", "notices.send", "reports.view"],
};

/** The assistant bus coordinator: runs the day, the roster, approvals and notices; terms, rules and routes stay read-only. */
export const busAssistantGrants = ["bus.coordinate", "bus.shift.assign", "bus.approve", "notices.send"];
