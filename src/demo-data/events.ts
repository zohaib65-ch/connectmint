// Events seed: committees mirror (ids from the committees module), facilities and bookings for the venue check,
// events in every lifecycle state, registrations, check-ins and volunteer sign-ups. Times are built relative to
// "now" in each camp's time zone so the demo always looks current.

import type { Audience, EventStatus, Stage } from "@/lib/api/domains/events/types";
export type EventCommittee = {
  id: string;
  campId: string;
  name: string;
  chairId: string | null;
  memberIds: string[];
  linkedCommitteeIds: string[];
  allocation: { id: string; name: string };
};

/** Mirrors the committees module seed (cmt_*). Chairs decide committee review; members can plan events. */
export const eventCommittees: EventCommittee[] = [
  {
    id: "cmt_social",
    campId: "camp_alder",
    name: "Social committee",
    chairId: "u_daniel",
    memberIds: ["u_daniel", "u_samir", "u_noor", "u_priya", "u_olu"],
    linkedCommitteeIds: ["cmt_children", "cmt_youth"],
    allocation: { id: "alloc_social_2026", name: "Social committee 2026 events" },
  },
  {
    id: "cmt_children",
    campId: "camp_alder",
    name: "Children's committee",
    chairId: "u_marta",
    memberIds: ["u_marta", "u_grace", "u_kwame"],
    linkedCommitteeIds: ["cmt_social", "cmt_youth"],
    allocation: { id: "alloc_children_2026", name: "Children's committee 2026 activities" },
  },
  {
    id: "cmt_youth",
    campId: "camp_alder",
    name: "Youth subcommittee",
    chairId: null,
    memberIds: [],
    linkedCommitteeIds: ["cmt_children"],
    allocation: { id: "alloc_youth_2026", name: "Youth committee 2026" },
  },
  {
    id: "cmt_environment",
    campId: "camp_alder",
    name: "Environment committee",
    chairId: null,
    memberIds: [],
    linkedCommitteeIds: [],
    allocation: { id: "alloc_env_2026", name: "Environment committee 2026" },
  },
  {
    id: "cmt_birch_garden",
    campId: "camp_birch",
    name: "Garden committee",
    chairId: "u_tom",
    memberIds: ["u_tom", "u_ama"],
    linkedCommitteeIds: [],
    allocation: { id: "alloc_birch_garden", name: "Garden club budget" },
  },
];

export const campAllocation = { id: "alloc_camp_events", name: "Camp events fund" };

export type SeedFacility = { id: string; campId: string; name: string; capacity: number; approverIds: string[] };

export const facilitiesSeed: SeedFacility[] = [
  { id: "fac_hall", campId: "camp_alder", name: "Community hall", capacity: 150, approverIds: ["u_reem"] },
  { id: "fac_pool", campId: "camp_alder", name: "Pool deck", capacity: 80, approverIds: ["u_reem"] },
  { id: "fac_park", campId: "camp_alder", name: "Central park", capacity: 400, approverIds: ["u_reem"] },
  { id: "fac_court", campId: "camp_alder", name: "Sports court", capacity: 60, approverIds: ["u_reem"] },
  { id: "fac_green", campId: "camp_birch", name: "Village green", capacity: 200, approverIds: ["u_eleanor"] },
];

/** Camp-wide spending limits for full-control coordinators publishing directly (minor units). */
export const spendingLimits: Record<string, number> = { u_samir: 500_000 };

export type StoredBooking = {
  id: string;
  campId: string;
  facilityId: string;
  kind: "booking" | "block";
  label: string;
  startsAt: string;
  endsAt: string;
};

export type StoredRound = { round: number; submittedAt: string; submittedBy: string; stages: Stage[]; outcome?: string };

export type StoredHistory = { id: string; at: string; actorId: string; action: string; reason?: string };

export type StoredEvent = {
  id: string;
  campId: string;
  title: string;
  description: string;
  status: EventStatus;
  startsAt: string;
  endsAt: string;
  venue: { type: "facility" | "other"; facilityId?: string; location?: string };
  hostedBy: { type: "committee" | "camp"; id?: string };
  coHostCommitteeIds: string[];
  audience: Audience;
  registrationRequired: boolean;
  capacity?: number;
  waitlistEnabled: boolean;
  registrationClosesAt?: string;
  consentRequired: boolean;
  consentText?: string;
  consentVersion: number;
  budget?: {
    requestedMinor: number;
    purpose: string;
    reservedMinor?: number;
    state: "none" | "reserved" | "released";
    reservedAt?: string;
    releasedAt?: string;
  };
  volunteerRoles: { id: string; name: string; places: number; signupIds: string[]; raceFill?: boolean }[];
  rounds: StoredRound[];
  ownerId: string;
  staffIds: string[];
  cancelReason?: string;
  closeout?: { reconciled: boolean };
  history: StoredHistory[];
  version: number;
  createdAt: string;
};

export type StoredAttendee = { attendeeId: string; personId: string; kind: "adult" | "child"; name: string; age?: number; hidden: boolean };

export type StoredRegistration = {
  id: string;
  eventId: string;
  campId: string;
  householdId: string;
  houseNumber: string;
  registrantId: string;
  registrantName: string;
  attendees: StoredAttendee[];
  status: "confirmed" | "waitlisted" | "cancelled";
  createdAt: string;
  consentVersion?: number;
  consentAcceptedAt?: string;
  ticketToken: string;
  checkIns: { id: string; attendeeId: string; at: string; byId: string }[];
  version: number;
  cancelledAt?: string;
};
