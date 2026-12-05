// Maintenance seed. Ids match the core seed (src/demo-data/community.ts: mnt_1042, mnt_1043, mnt_b201;
// people in seed/people.ts). Times are relative to when the store is built so "today", overdue and the 14-day
// reopen window always hold. Covers every "Mock scenarios" bullet of MNT-01…06 and MNT-08 the core seed allows.

import { BRAND, MOCK_PHOTO_FILLS } from "@/lib/brand-colors";
import { addDaysToLocalDate, localDateInZone } from "@/lib/format/date";
import type {
  AccessTimes,
  DeliveryStatus,
  DeliveryType,
  EmailType,
  InboundReply,
  MaintenanceCategory,
  MaintenanceLocation,
  Priority,
  RequestPhoto,
  RequestStatus,
  ScheduledVisit,
  TimelineEntry,
  Urgency,
  VerificationStatus,
} from "@/lib/api/domains/maintenance/types";

export type StoredRequest = {
  id: string;
  campId: string;
  reference: string;
  householdId: string;
  houseNumber: string;
  requesterId: string;
  status: RequestStatus;
  categoryId: string;
  location: { type: "house" | "common"; areaId?: string; details?: string };
  urgency: Urgency;
  priority: Priority;
  description: string;
  photos: RequestPhoto[];
  accessTimes: AccessTimes;
  someoneHome: boolean;
  accessNotes?: string;
  assigneeId: string | null;
  scheduledVisit: ScheduledVisit | null;
  escalated: boolean;
  completedAt?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  /** Scenario: the next write finds another coordinator already reassigned it (412 / crew 409). */
  reassignOnNextWrite?: string;
  /** Message ids each person has read (unread counts on crew cards). */
  readBy: Record<string, string[]>;
};

export type StoredMessage = {
  id: string;
  requestId: string;
  visibility: "resident" | "internal";
  body: string;
  attachments: { uploadId: string; url: string; name: string; contentType: string; size: number }[];
  author: { id?: string; name: string; role: string };
  via: "app" | "email";
  createdAt: string;
};

export type StoredTimeline = TimelineEntry & { requestId: string };

export type CrewRecord = { id: string; campId: string; name: string; email: string; active: boolean };

export type StoredRule = {
  id: string;
  campId: string;
  name: string;
  isDefault: boolean;
  conditions: { categoryIds: string[]; locations: string[]; urgencies: Urgency[] };
  recipientIds: string[];
  inboxIds: string[];
  escalationRecipientIds: string[];
  emailTypes: EmailType[];
  version: number;
};

export type StoredRecipient = { id: string; campId: string; name: string; email: string; status: VerificationStatus; version: number };
export type StoredInbox = StoredRecipient & { useAsReplyTo: boolean };

export type StoredDelivery = {
  id: string;
  campId: string;
  createdAt: string;
  requestId?: string;
  recipient: { id: string; email: string; kind: "recipient" | "inbox" | "member" };
  ruleId?: string;
  type: DeliveryType;
  subject: string;
  /** Final status; flow-created rows show queued → sent → final over a few seconds. */
  outcome: DeliveryStatus;
  /** Seeded rows are already final. */
  settled: boolean;
  error?: string;
  linkToken?: string;
};

export type StoredInbound = InboundReply & { campId: string };

export type StoredLink = {
  token: string;
  campId: string;
  kind: "request_link" | "recipient_verification";
  audience: "account" | "external";
  requestId?: string;
  recipientId?: string;
  inboxId?: string;
  /** Account links: the person the email went to. */
  personId?: string;
  email: string;
  expiresAt: string;
  usedAt?: string;
  acknowledgedAt?: string;
  acknowledgedBy?: string;
};

export const categoriesSeed: Record<string, MaintenanceCategory[]> = {
  camp_alder: [
    { id: "cat_ac", name: "Air conditioning", description: "Cooling, thermostats and vents", active: true },
    { id: "cat_plumbing", name: "Plumbing", description: "Taps, drains, leaks and water heaters", active: true },
    { id: "cat_electrical", name: "Electrical", description: "Lights, sockets and breakers", active: true },
    { id: "cat_appliances", name: "Appliances", description: "Camp-supplied ovens, fridges and washers", active: true },
    { id: "cat_doors", name: "Doors and locks", active: true },
    { id: "cat_pest", name: "Pest control", active: true },
    { id: "cat_landscaping", name: "Landscaping", active: true },
    { id: "cat_general", name: "General repairs", active: true },
    { id: "cat_internet", name: "Internet wiring", active: false },
  ],
  camp_birch: [
    { id: "catb_heating", name: "Heating", active: false },
    { id: "catb_plumbing", name: "Plumbing", active: false },
    { id: "catb_electrical", name: "Electrical", active: false },
    { id: "catb_grounds", name: "Grounds", active: false },
  ],
};

export const locationsSeed: Record<string, MaintenanceLocation[]> = {
  camp_alder: [
    { id: "loc_pool", name: "Pool" },
    { id: "loc_gym", name: "Gym" },
    { id: "loc_gate2", name: "Gate 2" },
    { id: "loc_main_gate", name: "Main gate" },
    { id: "loc_hall", name: "Community hall" },
    { id: "loc_playground", name: "Playground" },
    { id: "loc_tennis", name: "Tennis courts" },
    { id: "loc_carpark_b", name: "Car park B" },
  ],
  camp_birch: [
    { id: "locb_clubhouse", name: "Clubhouse" },
    { id: "locb_allotments", name: "Allotments" },
    { id: "locb_north_park", name: "North car park" },
  ],
};

/** Ravi (u_ravi) is the crew test account; the others are crew without app logins in the demo. Birch has no crew. */
export const crewSeed: CrewRecord[] = [
  { id: "u_ravi", campId: "camp_alder", name: "Ravi Menon", email: "ravi.menon@alder.example", active: true },
  { id: "crw_omar", campId: "camp_alder", name: "Omar Farouk", email: "omar.farouk@alder.example", active: true },
  { id: "crw_leila", campId: "camp_alder", name: "Leila Nasser", email: "leila.nasser@alder.example", active: true },
  { id: "crw_joseph", campId: "camp_alder", name: "Joseph Mwangi", email: "joseph.mwangi@alder.example", active: true },
  { id: "crw_hassan", campId: "camp_alder", name: "Hassan Qureshi", email: "hassan.qureshi@alder.example", active: false },
];

const PALETTE = MOCK_PHOTO_FILLS;

/** A neutral illustrated placeholder for a photo (mock mode has no image storage). */
export function photoPlaceholder(label: string, seed = 0): string {
  const color = PALETTE[seed % PALETTE.length];
  const safe = label.replace(/[<>&"']/g, "").slice(0, 28);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480"><rect width="640" height="480" fill="${color}"/><circle cx="470" cy="150" r="60" fill="${BRAND.white}" opacity="0.25"/><path d="M0 400 L200 230 L340 360 L440 280 L640 430 L640 480 L0 480 Z" fill="${BRAND.white}" opacity="0.2"/><text x="40" y="80" font-family="sans-serif" font-size="34" fill="${BRAND.white}">${safe}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const photo = (id: string, label: string, seed: number): RequestPhoto => {
  const url = photoPlaceholder(label, seed);
  return { uploadId: id, url, thumbUrl: url };
};

export function defaultPriority(urgency: Urgency): Priority {
  return urgency === "emergency" ? "P1" : urgency === "high" ? "P2" : urgency === "normal" ? "P3" : "P4";
}

const anyTime: AccessTimes = { anyTime: true, slots: [] };
const weekdayMornings: AccessTimes = { anyTime: false, slots: [{ weekdays: ["mon", "tue", "wed", "thu"], window: "morning" }] };
const afternoonsAndSat: AccessTimes = {
  anyTime: false,
  slots: [
    { weekdays: ["sun", "mon", "tue", "wed", "thu"], window: "afternoon" },
    { weekdays: ["sat"], window: "morning" },
  ],
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

type Spec = {
  id: string;
  ref: number | string;
  campId?: string;
  householdId: string;
  houseNumber: string;
  requesterId: string;
  status: RequestStatus;
  categoryId: string;
  description: string;
  urgency: Urgency;
  priority?: Priority;
  location?: StoredRequest["location"];
  assigneeId?: string | null;
  createdDaysAgo: number;
  /** Visit day relative to today in the camp zone. */
  visit?: { day: number; start: string; end: string };
  completedDaysAgo?: number;
  escalated?: boolean;
  photos?: RequestPhoto[];
  accessTimes?: AccessTimes;
  accessNotes?: string;
  someoneHome?: boolean;
  reassignOnNextWrite?: string;
};

const ARCHIVE: [string, string, string][] = [
  ["cat_plumbing", "Shower head replaced after low pressure.", "u_ravi"],
  ["cat_electrical", "Bedroom ceiling light fitting was loose.", "crw_omar"],
  ["cat_ac", "Annual AC filter clean in all rooms.", "u_ravi"],
  ["cat_doors", "Back door handle stiff and hard to turn.", "crw_leila"],
  ["cat_pest", "Ants along the kitchen skirting board.", "crw_joseph"],
  ["cat_general", "Wardrobe door came off its hinge.", "crw_omar"],
  ["cat_appliances", "Washing machine stopped mid-cycle with an E21 code.", "u_ravi"],
  ["cat_landscaping", "Front hedge overgrown onto the footpath.", "crw_joseph"],
  ["cat_plumbing", "Toilet cistern kept running after flushing.", "u_ravi"],
  ["cat_electrical", "Outdoor socket by the patio tripped the breaker.", "crw_leila"],
  ["cat_ac", "Thermostat display blank in the main bedroom.", "u_ravi"],
  ["cat_general", "Loose tile on the bathroom floor.", "crw_omar"],
  ["cat_doors", "Garage remote stopped opening the door.", "crw_leila"],
];

export function buildSeed(now: number) {
  const iso = (msAgo: number) => new Date(now - msAgo).toISOString();
  const tzOf = (campId: string) => (campId === "camp_birch" ? "Europe/London" : "Asia/Dubai");
  const today = (campId: string) => localDateInZone(new Date(now), tzOf(campId));

  const specs: Spec[] = [
    {
      id: "mnt_1042",
      ref: 1042,
      householdId: "hh_214",
      houseNumber: "214",
      requesterId: "u_noor",
      status: "assigned",
      categoryId: "cat_ac",
      description: "Living room unit is blowing warm air. It started on Sunday evening and the room reaches 30°C by the afternoon.",
      urgency: "high",
      assigneeId: "u_ravi",
      createdDaysAgo: 1,
      visit: { day: 0, start: "10:00", end: "11:30" },
      photos: [photo("upl_seed_1042a", "Living room AC unit", 0), photo("upl_seed_1042b", "Thermostat reading", 1)],
      accessTimes: weekdayMornings,
      accessNotes: "Our cat is shy, so keep the bedroom doors closed.",
    },
    {
      id: "mnt_1044",
      ref: 1044,
      householdId: "hh_214",
      houseNumber: "214",
      requesterId: "u_karim",
      status: "submitted",
      categoryId: "cat_plumbing",
      description: "Upstairs bathroom sink drains very slowly and gurgles.",
      urgency: "normal",
      location: { type: "house", details: "Upstairs bathroom" },
      createdDaysAgo: 0.1,
      accessTimes: afternoonsAndSat,
    },
    {
      id: "mnt_1045",
      ref: 1045,
      householdId: "hh_214",
      houseNumber: "214",
      requesterId: "u_noor",
      status: "in_progress",
      categoryId: "cat_electrical",
      description: "Two sockets in the kitchen stopped working after a power cut.",
      urgency: "high",
      assigneeId: "u_ravi",
      createdDaysAgo: 2,
      visit: { day: 0, start: "14:00", end: "16:00" },
      location: { type: "house", details: "Kitchen, left of the hob" },
    },
    {
      id: "mnt_1046",
      ref: 1046,
      householdId: "hh_214",
      houseNumber: "214",
      requesterId: "u_noor",
      status: "awaiting_parts_or_access",
      categoryId: "cat_appliances",
      description: "Oven door seal is torn and heat escapes when baking.",
      urgency: "normal",
      assigneeId: "u_ravi",
      createdDaysAgo: 6,
      visit: { day: 3, start: "09:00", end: "10:00" },
    },
    {
      id: "mnt_1047",
      ref: 1047,
      householdId: "hh_214",
      houseNumber: "214",
      requesterId: "u_karim",
      status: "reopened",
      categoryId: "cat_doors",
      description: "Front door lock sticks and the key is hard to turn.",
      urgency: "normal",
      assigneeId: "crw_omar",
      createdDaysAgo: 12,
      completedDaysAgo: 5,
    },
    {
      id: "mnt_1040",
      ref: 1040,
      householdId: "hh_214",
      houseNumber: "214",
      requesterId: "u_noor",
      status: "assigned",
      categoryId: "cat_pest",
      description: "Small cockroaches under the kitchen sink for the past week.",
      urgency: "normal",
      assigneeId: "crw_omar",
      createdDaysAgo: 8,
      visit: { day: -2, start: "09:00", end: "11:00" },
    },
    {
      id: "mnt_1048",
      ref: 1048,
      householdId: "hh_214",
      houseNumber: "214",
      requesterId: "u_noor",
      status: "assigned",
      categoryId: "cat_electrical",
      description: "One of the underwater pool lights flickers on and off after dark.",
      urgency: "low",
      location: { type: "common", areaId: "loc_pool", details: "Deep end, near the ladder" },
      assigneeId: "crw_leila",
      createdDaysAgo: 3,
      accessTimes: anyTime,
      someoneHome: false,
    },
    {
      id: "mnt_1038",
      ref: 1038,
      householdId: "hh_214",
      houseNumber: "214",
      requesterId: "u_karim",
      status: "completed",
      categoryId: "cat_plumbing",
      description: "Kitchen mixer tap drips constantly, even when fully closed.",
      urgency: "normal",
      assigneeId: "u_ravi",
      createdDaysAgo: 7,
      completedDaysAgo: 3,
      photos: [photo("upl_seed_1038a", "Dripping kitchen tap", 2)],
    },
    {
      id: "mnt_1030",
      ref: 1030,
      householdId: "hh_214",
      houseNumber: "214",
      requesterId: "u_noor",
      status: "closed",
      categoryId: "cat_ac",
      description: "Water dripping from the bedroom AC unit onto the floor.",
      urgency: "high",
      assigneeId: "u_ravi",
      createdDaysAgo: 24,
      completedDaysAgo: 20,
    },
    {
      id: "mnt_1029",
      ref: 1029,
      householdId: "hh_214",
      houseNumber: "214",
      requesterId: "u_karim",
      status: "cancelled",
      categoryId: "cat_general",
      description: "Squeaky stair, fixed it ourselves.",
      urgency: "low",
      createdDaysAgo: 26,
    },
    // Other households, for the console and crew views.
    {
      id: "mnt_1043",
      ref: 1043,
      householdId: "hh_305",
      houseNumber: "305",
      requesterId: "u_priya",
      status: "submitted",
      categoryId: "cat_plumbing",
      description: "Kitchen tap drips constantly.",
      urgency: "normal",
      createdDaysAgo: 0.5,
    },
    {
      id: "mnt_1039",
      ref: 1039,
      householdId: "hh_305",
      houseNumber: "305",
      requesterId: "u_arjun",
      status: "in_progress",
      categoryId: "cat_ac",
      description: "AC unit leaking water onto the wall socket below it.",
      urgency: "emergency",
      assigneeId: "crw_joseph",
      createdDaysAgo: 1,
      escalated: true,
      visit: { day: 0, start: "08:00", end: "09:00" },
    },
    {
      id: "mnt_1037",
      ref: 1037,
      householdId: "hh_042",
      houseNumber: "42",
      requesterId: "u_fatima",
      status: "submitted",
      categoryId: "cat_landscaping",
      description: "Broken branch hanging over the toddler swings.",
      urgency: "high",
      location: { type: "common", areaId: "loc_playground", details: "Toddler swings" },
      createdDaysAgo: 0.3,
      accessTimes: anyTime,
      someoneHome: false,
    },
    {
      id: "mnt_1036",
      ref: 1036,
      householdId: "hh_156",
      houseNumber: "156",
      requesterId: "u_lucas",
      status: "assigned",
      categoryId: "cat_doors",
      description: "Garage door sticks halfway when opening.",
      urgency: "normal",
      assigneeId: "u_ravi",
      createdDaysAgo: 4,
      visit: { day: 1, start: "13:00", end: "14:00" },
      reassignOnNextWrite: "crw_leila",
    },
    {
      id: "mnt_1035",
      ref: 1035,
      householdId: "hh_221",
      houseNumber: "221",
      requesterId: "u_marta",
      status: "awaiting_parts_or_access",
      categoryId: "cat_appliances",
      description: "Fridge freezer is icing up at the back.",
      urgency: "normal",
      assigneeId: "crw_omar",
      createdDaysAgo: 9,
    },
    {
      id: "mnt_1034",
      ref: 1034,
      householdId: "hh_090",
      houseNumber: "90",
      requesterId: "u_aiko",
      status: "completed",
      categoryId: "cat_electrical",
      description: "Hallway light switch sparks when pressed.",
      urgency: "high",
      assigneeId: "crw_joseph",
      createdDaysAgo: 4,
      completedDaysAgo: 1,
    },
    {
      id: "mnt_1033",
      ref: 1033,
      householdId: "hh_310",
      houseNumber: "310",
      requesterId: "u_kwame",
      status: "submitted",
      categoryId: "cat_electrical",
      description: "Circuit breaker for the upstairs rooms trips every evening.",
      urgency: "high",
      createdDaysAgo: 1.5,
    },
    {
      id: "mnt_1032",
      ref: 1032,
      householdId: "hh_042",
      houseNumber: "42",
      requesterId: "u_fatima",
      status: "closed",
      categoryId: "cat_general",
      description: "Curtain rail came away from the wall.",
      urgency: "low",
      assigneeId: "crw_omar",
      createdDaysAgo: 15,
      completedDaysAgo: 11,
    },
    {
      id: "mnt_1031",
      ref: 1031,
      householdId: "hh_090",
      houseNumber: "90",
      requesterId: "u_samir",
      status: "assigned",
      categoryId: "cat_general",
      description: "Gym treadmill belt slips at higher speeds.",
      urgency: "normal",
      location: { type: "common", areaId: "loc_gym" },
      assigneeId: "crw_joseph",
      createdDaysAgo: 5,
      visit: { day: -1, start: "16:00", end: "17:00" },
      accessTimes: anyTime,
      someoneHome: false,
    },
    {
      id: "mnt_b201",
      ref: 2201,
      campId: "camp_birch",
      householdId: "hh_b27",
      houseNumber: "27",
      requesterId: "u_ama",
      status: "submitted",
      categoryId: "catb_electrical",
      description: "Porch light flickers.",
      urgency: "low",
      createdDaysAgo: 2,
    },
  ];

  // Archive: 26 closed requests for House 214 so the Completed tab needs "Load more".
  for (let i = 0; i < 26; i += 1) {
    const [categoryId, description, assigneeId] = ARCHIVE[i % ARCHIVE.length]!;
    specs.push({
      id: `mnt_${1001 + i}`,
      ref: 1001 + i,
      householdId: "hh_214",
      houseNumber: "214",
      requesterId: i % 2 ? "u_karim" : "u_noor",
      status: "closed",
      categoryId,
      description,
      urgency: i % 5 === 0 ? "high" : i % 3 === 0 ? "low" : "normal",
      assigneeId,
      createdDaysAgo: 240 - i * 8,
      completedDaysAgo: 236 - i * 8,
    });
  }

  const requests: StoredRequest[] = specs.map((s) => {
    const campId = s.campId ?? "camp_alder";
    const created = iso(s.createdDaysAgo * DAY);
    const completedAt = s.completedDaysAgo !== undefined ? iso(s.completedDaysAgo * DAY) : undefined;
    return {
      id: s.id,
      campId,
      reference: `MR-${s.ref}`,
      householdId: s.householdId,
      houseNumber: s.houseNumber,
      requesterId: s.requesterId,
      status: s.status,
      categoryId: s.categoryId,
      location: s.location ?? { type: "house" },
      urgency: s.urgency,
      priority: s.priority ?? defaultPriority(s.urgency),
      description: s.description,
      photos: s.photos ?? [],
      accessTimes: s.accessTimes ?? afternoonsAndSat,
      someoneHome: s.someoneHome ?? true,
      accessNotes: s.accessNotes,
      assigneeId: s.assigneeId ?? null,
      scheduledVisit: s.visit ? { date: addDaysToLocalDate(today(campId), s.visit.day), start: s.visit.start, end: s.visit.end } : null,
      escalated: s.escalated ?? false,
      completedAt,
      version: 3,
      createdAt: created,
      updatedAt: completedAt ?? iso(Math.max(0, s.createdDaysAgo - 0.2) * DAY),
      reassignOnNextWrite: s.reassignOnNextWrite,
      readBy: {},
    };
  });

  const names: Record<string, string> = {
    u_noor: "Noor Haddad",
    u_karim: "Karim Haddad",
    u_priya: "Priya Nair",
    u_arjun: "Arjun Nair",
    u_fatima: "Fatima Al Mansoori",
    u_lucas: "Lucas Fernandes",
    u_marta: "Marta Kowalski",
    u_aiko: "Aiko Tanaka",
    u_samir: "Samir Tanaka",
    u_kwame: "Kwame Mensah",
    u_ama: "Ama Osei",
  };
  const crewName = (id: string) => crewSeed.find((c) => c.id === id)?.name ?? "Crew member";
  const coordinator = { id: "u_aiko", name: "Aiko Tanaka", role: "Camp admin" };

  // Timeline: a plausible, immutable history per request.
  const timeline: StoredTimeline[] = [];
  let seq = 0;
  const add = (r: StoredRequest, e: Omit<TimelineEntry, "id">) => timeline.push({ ...e, id: `tl_${(seq += 1)}`, requestId: r.id });
  for (const r of requests) {
    const t0 = new Date(r.createdAt).getTime();
    const at = (h: number) => new Date(Math.min(t0 + h * HOUR, now - 60_000)).toISOString();
    add(r, {
      type: "status",
      to: "submitted",
      actor: { id: r.requesterId, name: names[r.requesterId] ?? "Resident", role: "Resident" },
      occurredAt: r.createdAt,
    });
    if (r.status === "cancelled") {
      add(r, {
        type: "status",
        from: "submitted",
        to: "cancelled",
        actor: { id: r.requesterId, name: names[r.requesterId] ?? "Resident", role: "Resident" },
        occurredAt: at(3),
      });
      continue;
    }
    if (!r.assigneeId) continue;
    add(r, { type: "assignment", to: crewName(r.assigneeId), actor: coordinator, occurredAt: at(1) });
    add(r, { type: "status", from: "submitted", to: "assigned", actor: coordinator, occurredAt: at(1) });
    if (r.scheduledVisit)
      add(r, {
        type: "schedule",
        to: `${r.scheduledVisit.date} ${r.scheduledVisit.start}–${r.scheduledVisit.end}`,
        actor: coordinator,
        occurredAt: at(1.5),
      });
    if (r.status === "assigned") continue;
    const crew = { id: r.assigneeId, name: crewName(r.assigneeId), role: "Maintenance crew" };
    add(r, { type: "status", from: "assigned", to: "in_progress", actor: crew, occurredAt: at(4) });
    if (r.status === "in_progress") {
      if (r.escalated)
        add(r, {
          type: "escalation",
          note: "Water near a live socket. Needs an electrician as well.",
          actor: coordinator,
          occurredAt: at(5),
        });
      continue;
    }
    if (r.status === "awaiting_parts_or_access") {
      add(r, {
        type: "status",
        from: "in_progress",
        to: "awaiting_parts_or_access",
        note: "Replacement part ordered from the supplier, due in 3 days.",
        actor: crew,
        occurredAt: at(6),
      });
      continue;
    }
    const completed = r.completedAt ?? at(8);
    add(r, {
      type: "status",
      from: "in_progress",
      to: "completed",
      note: "Fixed and tested with the resident.",
      actor: crew,
      occurredAt: completed,
    });
    if (r.status === "closed") {
      add(r, {
        type: "status",
        from: "completed",
        to: "closed",
        actor: { id: r.requesterId, name: names[r.requesterId] ?? "Resident", role: "Resident" },
        occurredAt: new Date(new Date(completed).getTime() + DAY).toISOString(),
      });
    }
    if (r.status === "reopened") {
      add(r, {
        type: "reopen",
        from: "completed",
        to: "reopened",
        note: "The lock is sticking again since the weekend.",
        actor: { id: r.requesterId, name: names[r.requesterId] ?? "Resident", role: "Resident" },
        occurredAt: iso(2 * DAY),
      });
    }
  }

  const messages: StoredMessage[] = [
    {
      id: "msg_1042_1",
      requestId: "mnt_1042",
      visibility: "resident",
      body: "It's the unit on the wall facing the garden. The remote shows 18°C but the air is warm.",
      attachments: [],
      author: { id: "u_noor", name: "Noor Haddad", role: "Resident" },
      via: "app",
      createdAt: iso(20 * HOUR),
    },
    {
      id: "msg_1042_2",
      requestId: "mnt_1042",
      visibility: "resident",
      body: "Thanks Noor. I'll bring a replacement capacitor and should be with you at 10:00.",
      attachments: [],
      author: { id: "u_ravi", name: "Ravi Menon", role: "Maintenance crew" },
      via: "app",
      createdAt: iso(18 * HOUR),
    },
    {
      id: "msg_1042_3",
      requestId: "mnt_1042",
      visibility: "internal",
      body: "Gree 2.5 ton split unit, installed 2021. Capacitor is in the van.",
      attachments: [],
      author: { id: "u_ravi", name: "Ravi Menon", role: "Maintenance crew" },
      via: "app",
      createdAt: iso(17 * HOUR),
    },
    {
      id: "msg_1038_1",
      requestId: "mnt_1038",
      visibility: "resident",
      body: "Cartridge replaced and the tap is no longer dripping. Let us know if it starts again.",
      attachments: [],
      author: { id: "u_ravi", name: "Ravi Menon", role: "Maintenance crew" },
      via: "app",
      createdAt: iso(3 * DAY),
    },
    {
      id: "msg_1038_2",
      requestId: "mnt_1038",
      visibility: "resident",
      body: "Thank you, it's working well. Much quieter at night now.",
      attachments: [],
      author: { id: "u_karim", name: "Karim Haddad", role: "Resident" },
      via: "email",
      createdAt: iso(2.8 * DAY),
    },
    {
      id: "msg_1038_3",
      requestId: "mnt_1038",
      visibility: "internal",
      body: "Used the last spare cartridge. Reorder two for stock.",
      attachments: [],
      author: { id: "u_ravi", name: "Ravi Menon", role: "Maintenance crew" },
      via: "app",
      createdAt: iso(2.9 * DAY),
    },
    {
      id: "msg_1047_1",
      requestId: "mnt_1047",
      visibility: "resident",
      body: "The lock is sticking again since the weekend, worse in the mornings.",
      attachments: [],
      author: { id: "u_karim", name: "Karim Haddad", role: "Resident" },
      via: "app",
      createdAt: iso(2 * DAY),
    },
    {
      id: "msg_1039_1",
      requestId: "mnt_1039",
      visibility: "resident",
      body: "We've switched off the breaker for that room as a precaution.",
      attachments: [],
      author: { name: "Maintenance desk", role: "Shared inbox" },
      via: "email",
      createdAt: iso(20 * HOUR),
    },
  ];

  const rules: StoredRule[] = [
    {
      id: "rule_pool",
      campId: "camp_alder",
      name: "Pool and gym",
      isDefault: false,
      conditions: { categoryIds: [], locations: ["loc_pool", "loc_gym"], urgencies: [] },
      recipientIds: ["rcp_amina"],
      inboxIds: ["inb_pool"],
      escalationRecipientIds: ["rcp_amina"],
      emailTypes: ["new_request", "status_change"],
      version: 2,
    },
    {
      id: "rule_urgent",
      campId: "camp_alder",
      name: "Emergencies and high urgency",
      isDefault: false,
      conditions: { categoryIds: [], locations: [], urgencies: ["emergency", "high"] },
      recipientIds: ["rcp_amina", "rcp_tariq"],
      inboxIds: ["inb_desk"],
      escalationRecipientIds: ["rcp_amina"],
      emailTypes: ["new_request", "status_change", "escalation"],
      version: 1,
    },
    {
      id: "rule_default_alder",
      campId: "camp_alder",
      name: "Default",
      isDefault: true,
      conditions: { categoryIds: [], locations: [], urgencies: [] },
      recipientIds: ["rcp_amina", "rcp_sam"],
      inboxIds: ["inb_desk"],
      escalationRecipientIds: [],
      emailTypes: ["new_request", "status_change", "escalation"],
      version: 4,
    },
    {
      id: "rule_default_birch",
      campId: "camp_birch",
      name: "Default",
      isDefault: true,
      conditions: { categoryIds: [], locations: [], urgencies: [] },
      recipientIds: [],
      inboxIds: [],
      escalationRecipientIds: [],
      emailTypes: ["new_request", "status_change", "escalation"],
      version: 1,
    },
  ];

  const recipients: StoredRecipient[] = [
    { id: "rcp_amina", campId: "camp_alder", name: "Amina Rauf", email: "amina.rauf@alder.example", status: "verified", version: 1 },
    { id: "rcp_sam", campId: "camp_alder", name: "Sam Kirby", email: "sam.kirby@example.com", status: "pending_verification", version: 1 },
    {
      id: "rcp_tariq",
      campId: "camp_alder",
      name: "Tariq Aziz",
      email: "tariq.aziz@coolair-services.example",
      status: "bounced",
      version: 2,
    },
    { id: "rcp_helen", campId: "camp_alder", name: "Helen Brooks", email: "helen.brooks@alder.example", status: "disabled", version: 3 },
  ];

  const inboxes: StoredInbox[] = [
    {
      id: "inb_desk",
      campId: "camp_alder",
      name: "Maintenance desk",
      email: "maintenance@alder.example",
      status: "verified",
      useAsReplyTo: true,
      version: 1,
    },
    {
      id: "inb_pool",
      campId: "camp_alder",
      name: "Pool contractor",
      email: "service@bluewave-pools.example",
      status: "pending_verification",
      useAsReplyTo: false,
      version: 1,
    },
  ];

  const d = (
    id: string,
    hoursAgo: number,
    type: DeliveryType,
    subject: string,
    recipient: StoredDelivery["recipient"],
    outcome: DeliveryStatus,
    extra: Partial<StoredDelivery> = {},
  ): StoredDelivery => ({
    id,
    campId: "camp_alder",
    createdAt: iso(hoursAgo * HOUR),
    type,
    subject,
    recipient,
    outcome,
    settled: true,
    ...extra,
  });
  const amina = { id: "rcp_amina", email: "amina.rauf@alder.example", kind: "recipient" as const };
  const desk = { id: "inb_desk", email: "maintenance@alder.example", kind: "inbox" as const };
  const deliveries: StoredDelivery[] = [
    d("dlv_01", 22, "new_request", "New maintenance request MR-1039: Air conditioning", amina, "delivered", {
      requestId: "mnt_1039",
      ruleId: "rule_urgent",
      linkToken: "ext-1039",
    }),
    d(
      "dlv_02",
      22,
      "new_request",
      "New maintenance request MR-1039: Air conditioning",
      { id: "rcp_tariq", email: "tariq.aziz@coolair-services.example", kind: "recipient" },
      "bounced",
      {
        requestId: "mnt_1039",
        ruleId: "rule_urgent",
        error: "Mailbox does not exist (550 5.1.1).",
      },
    ),
    d("dlv_03", 21, "escalation", "Escalated: MR-1039 Air conditioning", amina, "delivered", {
      requestId: "mnt_1039",
      ruleId: "rule_urgent",
    }),
    d("dlv_04", 30, "new_request", "New maintenance request MR-1033: Electrical", desk, "failed", {
      requestId: "mnt_1033",
      ruleId: "rule_urgent",
      error: "The email provider timed out. Retry to send it again.",
    }),
    d(
      "dlv_05",
      30,
      "new_request",
      "New maintenance request MR-1033: Electrical",
      { id: "rcp_sam", email: "sam.kirby@example.com", kind: "recipient" },
      "skipped_unverified",
      {
        requestId: "mnt_1033",
        ruleId: "rule_default_alder",
        error: "Skipped until the address is verified.",
      },
    ),
    d(
      "dlv_06",
      48,
      "verification",
      "Confirm your address for Alder Grove maintenance emails",
      { id: "rcp_sam", email: "sam.kirby@example.com", kind: "recipient" },
      "delivered",
    ),
    d(
      "dlv_07",
      72,
      "status_change",
      "MR-1038 is now Completed",
      { id: "u_karim", email: "karim.haddad@alder.example", kind: "member" },
      "delivered",
      { requestId: "mnt_1038", linkToken: "req-karim-1038" },
    ),
    d("dlv_08", 80, "test", "Test email from rule Pool and gym", amina, "delivered", { ruleId: "rule_pool" }),
    d("dlv_09", 5, "new_request", "New maintenance request MR-1037: Landscaping", desk, "sent", {
      requestId: "mnt_1037",
      ruleId: "rule_urgent",
    }),
    d(
      "dlv_10",
      5,
      "confirmation",
      "We received your request MR-1037",
      { id: "u_fatima", email: "fatima.almansoori@alder.example", kind: "member" },
      "delivered",
      { requestId: "mnt_1037" },
    ),
  ];

  const inbound: StoredInbound[] = [
    {
      id: "inb_r1",
      campId: "camp_alder",
      receivedAt: iso(2.8 * DAY),
      from: "karim.haddad@alder.example",
      request: { id: "mnt_1038", reference: "MR-1038" },
      status: "posted",
      messageId: "msg_1038_2",
    },
    {
      id: "inb_r2",
      campId: "camp_alder",
      receivedAt: iso(20 * HOUR),
      from: "maintenance@alder.example",
      request: { id: "mnt_1039", reference: "MR-1039" },
      status: "posted",
      messageId: "msg_1039_1",
    },
    {
      id: "inb_r3",
      campId: "camp_alder",
      receivedAt: iso(30 * HOUR),
      from: "j•••@gmail.example",
      request: { id: "mnt_1033", reference: "MR-1033" },
      status: "rejected_unknown_sender",
    },
    {
      id: "inb_r4",
      campId: "camp_alder",
      receivedAt: iso(4 * DAY),
      from: "noor.haddad@alder.example",
      request: { id: "mnt_1030", reference: "MR-1030" },
      status: "rejected_expired_link",
    },
    {
      id: "inb_r5",
      campId: "camp_alder",
      receivedAt: iso(26 * HOUR),
      from: "amina.rauf@alder.example",
      request: { id: "mnt_1039", reference: "MR-1039" },
      status: "attachment_quarantined",
    },
    { id: "inb_r6", campId: "camp_alder", receivedAt: iso(50 * HOUR), from: "amina.rauf@alder.example", status: "unreadable" },
  ];

  const links: StoredLink[] = [
    {
      token: "req-noor-1042",
      campId: "camp_alder",
      kind: "request_link",
      audience: "account",
      requestId: "mnt_1042",
      personId: "u_noor",
      email: "noor.haddad@alder.example",
      expiresAt: iso(-29 * DAY),
    },
    {
      token: "req-karim-1038",
      campId: "camp_alder",
      kind: "request_link",
      audience: "account",
      requestId: "mnt_1038",
      personId: "u_karim",
      email: "karim.haddad@alder.example",
      expiresAt: iso(-27 * DAY),
    },
    {
      token: "ext-1039",
      campId: "camp_alder",
      kind: "request_link",
      audience: "external",
      requestId: "mnt_1039",
      recipientId: "rcp_amina",
      email: "amina.rauf@alder.example",
      expiresAt: iso(-29 * DAY),
    },
    {
      token: "ext-1037-ack",
      campId: "camp_alder",
      kind: "request_link",
      audience: "external",
      requestId: "mnt_1037",
      inboxId: "inb_desk",
      email: "maintenance@alder.example",
      expiresAt: iso(-29 * DAY),
      acknowledgedAt: iso(3 * HOUR),
      acknowledgedBy: "maintenance@alder.example",
    },
    {
      token: "verify-sam",
      campId: "camp_alder",
      kind: "recipient_verification",
      audience: "external",
      recipientId: "rcp_sam",
      email: "sam.kirby@example.com",
      expiresAt: iso(-48 * HOUR),
    },
    {
      token: "verify-used",
      campId: "camp_alder",
      kind: "recipient_verification",
      audience: "external",
      recipientId: "rcp_amina",
      email: "amina.rauf@alder.example",
      expiresAt: iso(-24 * HOUR),
      usedAt: iso(30 * DAY),
    },
    {
      token: "req-expired",
      campId: "camp_alder",
      kind: "request_link",
      audience: "account",
      requestId: "mnt_1030",
      personId: "u_noor",
      email: "noor.haddad@alder.example",
      expiresAt: iso(2 * DAY),
    },
    {
      token: "verify-expired",
      campId: "camp_alder",
      kind: "recipient_verification",
      audience: "external",
      inboxId: "inb_pool",
      email: "service@bluewave-pools.example",
      expiresAt: iso(DAY),
    },
  ];

  return { requests, timeline, messages, rules, recipients, inboxes, deliveries, inbound, links, crew: structuredClone(crewSeed) };
}
