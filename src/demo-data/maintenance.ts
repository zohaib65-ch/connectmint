// Maintenance seed. Ids match the core seed (src/demo-data/community.ts: mnt_1042, mnt_1043, mnt_b201;
// people in seed/people.ts). Times are relative to when the store is built so "today", overdue and the 14-day
// reopen window always hold. Covers every "Mock scenarios" bullet of MNT-01…06 and MNT-08 the core seed allows.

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
