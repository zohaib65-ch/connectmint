// Events seed: committees mirror (ids from the committees module), facilities and bookings for the venue check,
// events in every lifecycle state, registrations, check-ins and volunteer sign-ups. Times are built relative to
// "now" in each camp's time zone so the demo always looks current.
import "server-only";
import { addDaysToLocalDate, localDateInZone, zonedToUtc } from "@/lib/format/date";
import type { Audience, EventStatus, Stage, StageDecision, StageKey } from "@/lib/api/domains/events/types";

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

const TZ: Record<string, string> = { camp_alder: "Asia/Dubai", camp_birch: "Europe/London" };

/** Simple non-cryptographic hash for stable mock tokens. */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
export const tokenFor = (regId: string) => `TKT-${hash(regId).toString(36).toUpperCase().padStart(7, "0")}${hash(`${regId}x`).toString(36).toUpperCase().slice(0, 4)}`;

const SYN_NAMES: [string, string, string][] = [
  ["Hassan", "Qureshi", "12"], ["Elena", "Petrova", "17"], ["Matteo", "Ricci", "23"], ["Aisha", "Bello", "31"],
  ["Jonas", "Berg", "38"], ["Mariam", "Saleh", "44"], ["Chen", "Wei", "51"], ["Laura", "Gómez", "57"],
  ["Tariq", "Aziz", "63"], ["Hannah", "Schmidt", "70"], ["Ravi", "Iyer", "76"], ["Zara", "Khan", "82"],
  ["Pedro", "Alves", "95"], ["Amara", "Nwosu", "101"], ["Ines", "Duarte", "108"], ["Kenji", "Mori", "126"],
  ["Sara", "Lindqvist", "133"], ["Omar", "Farouk", "141"], ["Nadine", "Haddad", "149"], ["Victor", "Dumas", "162"],
  ["Lina", "Yousef", "170"], ["Ben", "Carter", "188"], ["Maya", "Stein", "195"], ["Ali", "Rashed", "203"],
];
const PARTNER_NAMES = ["Sam", "Rania", "Luca", "Joanna", "Imran", "Clara", "Felix", "Huda"];
const CHILD_NAMES = ["Adam", "Lea", "Sami", "Nora", "Yara", "Leo", "Mila", "Rami", "Ivy", "Kai"];

export function buildEventsSeed(now: number) {
  const iso = (ms: number) => new Date(ms).toISOString();
  const at = (campId: string, dayOffset: number, time: string) => {
    const tz = TZ[campId] ?? "UTC";
    const today = localDateInZone(new Date(now), tz);
    return zonedToUtc(addDaysToLocalDate(today, dayOffset), time, tz);
  };
  const A = (d: number, t: string) => at("camp_alder", d, t);
  const ago = (days: number) => iso(now - days * 86_400_000);

  const decision = (reviewer: string, d: "approve" | "return", daysAgo: number, comment?: string, committeeId?: string): StageDecision => ({
    reviewer: { id: reviewer, name: "" },
    decision: d,
    decidedAt: ago(daysAgo),
    ...(comment ? { comment } : {}),
    ...(committeeId ? { committeeId } : {}),
  });
  const stage = (key: StageKey, state: Stage["state"], decisions: StageDecision[] = [], extra: Partial<Stage> = {}): Stage => ({
    key,
    state,
    decisions,
    ...extra,
  });
  const allApproved = (committee: string | null, daysAgo: number, finance = "u_fatima", facility: string | null = "u_reem"): Stage[] => [
    committee
      ? stage("committee", "approved", [decision(committee, "approve", daysAgo + 2, undefined, "x")])
      : stage("committee", "skipped", [], { skipReason: "Camp-hosted event with no committee." }),
    stage("finance", "approved", [decision(finance, "approve", daysAgo)]),
    facility
      ? stage("facility", "approved", [decision(facility, "approve", daysAgo)])
      : stage("facility", "skipped", [], { skipReason: "No camp facility is booked." }),
  ];

  const base = {
    coHostCommitteeIds: [] as string[],
    audience: "camp" as Audience,
    registrationRequired: true,
    waitlistEnabled: true,
    consentRequired: false,
    consentVersion: 1,
    volunteerRoles: [] as StoredEvent["volunteerRoles"],
    rounds: [] as StoredRound[],
    staffIds: [] as string[],
    history: [] as StoredHistory[],
    version: 3,
    createdAt: ago(40),
  };
  const hist = (entries: [number, string, string, string?][]): StoredHistory[] =>
    entries.map(([d, actorId, action, reason], i) => ({ id: `h${i}`, at: ago(d), actorId, action, ...(reason ? { reason } : {}) }));

  const committeeStageFor = (hostId: string | undefined, chairId: string, daysAgo: number) =>
    stage("committee", "approved", [decision(chairId, "approve", daysAgo, undefined, hostId)]);

  const events: StoredEvent[] = [
    {
      ...base,
      id: "evt_spring_fair",
      campId: "camp_alder",
      title: "Spring fair",
      description:
        "Food stalls, games and live music in Central park. Bring the whole household. Stalls take cash and cards, and there is a quiet tent for younger children.",
      status: "published",
      startsAt: A(4, "16:00"),
      endsAt: A(4, "20:00"),
      venue: { type: "facility", facilityId: "fac_park" },
      hostedBy: { type: "committee", id: "cmt_social" },
      coHostCommitteeIds: ["cmt_children"],
      capacity: 40,
      registrationClosesAt: A(3, "18:00"),
      budget: { requestedMinor: 600_000, purpose: "Stalls, sound system and decorations", reservedMinor: 600_000, state: "reserved", reservedAt: ago(10) },
      volunteerRoles: [
        { id: "vr_setup", name: "Setup crew", places: 4, signupIds: ["u_olu", "u_priya", "u_karim"] },
        { id: "vr_raffle", name: "Raffle desk", places: 2, signupIds: ["u_grace"], raceFill: true },
        { id: "vr_face", name: "Face painting", places: 3, signupIds: [] },
      ],
      rounds: [
        {
          round: 1,
          submittedAt: ago(14),
          submittedBy: "u_daniel",
          stages: [
            stage("committee", "approved", [
              decision("u_marta", "approve", 13, undefined, "cmt_children"),
              decision("u_daniel", "approve", 13, undefined, "cmt_social"),
            ]),
            stage("finance", "approved", [decision("u_fatima", "approve", 11, "Within the committee allocation.")]),
            stage("facility", "approved", [decision("u_reem", "approve", 10)]),
          ],
          outcome: "Approved",
        },
      ],
      ownerId: "u_samir",
      staffIds: ["u_olu"],
      history: hist([
        [15, "u_samir", "Created the draft"],
        [14, "u_samir", "Submitted for review"],
        [13, "u_marta", "Approved committee review"],
        [13, "u_daniel", "Approved committee review"],
        [11, "u_fatima", "Approved finance review"],
        [10, "u_reem", "Approved facility review"],
        [10, "u_reem", "Budget reserved and Central park booked"],
        [9, "u_samir", "Published the event"],
      ]),
    },
    {
      ...base,
      id: "evt_fair_setup",
      campId: "camp_alder",
      title: "Spring fair setup",
      description: "Help put up stalls and lights for the Spring fair. No registration needed, just turn up.",
      status: "published",
      startsAt: A(0, "18:30"),
      endsAt: A(0, "20:30"),
      venue: { type: "other", location: "Central park, north gate" },
      hostedBy: { type: "committee", id: "cmt_social" },
      registrationRequired: false,
      waitlistEnabled: false,
      volunteerRoles: [{ id: "vr_lights", name: "Lights and cables", places: 4, signupIds: ["u_olu"] }],
      rounds: [{ round: 1, submittedAt: ago(8), submittedBy: "u_samir", stages: allApproved("u_daniel", 6, "u_fatima", null), outcome: "Approved" }],
      ownerId: "u_samir",
      history: hist([[8, "u_samir", "Submitted for review"], [6, "u_samir", "Published the event"]]),
    },
    {
      ...base,
      id: "evt_quiz",
      campId: "camp_alder",
      title: "Quiz night",
      description: "Teams of up to four. Prizes for the top three tables. Snacks provided.",
      status: "published",
      startsAt: A(6, "19:00"),
      endsAt: A(6, "22:00"),
      venue: { type: "facility", facilityId: "fac_hall" },
      hostedBy: { type: "committee", id: "cmt_social" },
      capacity: 24,
      rounds: [{ round: 1, submittedAt: ago(12), submittedBy: "u_olu", stages: allApproved("u_daniel", 9), outcome: "Approved" }],
      ownerId: "u_olu",
      staffIds: ["u_olu"],
      history: hist([[12, "u_olu", "Submitted for review"], [8, "u_daniel", "Published the event"]]),
    },
    {
      ...base,
      id: "evt_kids_art",
      campId: "camp_alder",
      title: "Kids' art workshop",
      description: "Painting and clay for ages 5 to 12, with a parent or carer staying on site. Aprons provided.",
      status: "published",
      startsAt: A(8, "10:00"),
      endsAt: A(8, "12:00"),
      venue: { type: "facility", facilityId: "fac_hall" },
      hostedBy: { type: "committee", id: "cmt_children" },
      capacity: 20,
      consentRequired: true,
      consentText:
        "I agree that the children I register may take part in supervised art activities, and that a parent or carer stays on site for the whole session.",
      rounds: [{ round: 1, submittedAt: ago(9), submittedBy: "u_marta", stages: allApproved("u_marta", 7), outcome: "Approved" }],
      ownerId: "u_kwame",
      history: hist([[9, "u_kwame", "Submitted for review"], [6, "u_kwame", "Published the event"]]),
    },
    {
      ...base,
      id: "evt_pool_party",
      campId: "camp_alder",
      title: "Pool party",
      description: "Music, games and a lifeguard on duty. Children must be accompanied by an adult.",
      status: "published",
      startsAt: iso(Math.floor((now - 3_600_000) / 900_000) * 900_000),
      endsAt: iso(Math.floor((now + 2 * 3_600_000) / 900_000) * 900_000),
      venue: { type: "facility", facilityId: "fac_pool" },
      hostedBy: { type: "camp" },
      capacity: 10,
      consentRequired: true,
      consentText: "I confirm the children I register can swim or will wear a flotation aid, and an adult from my household stays with them.",
      consentVersion: 2,
      rounds: [
        {
          round: 1,
          submittedAt: ago(10),
          submittedBy: "u_aiko",
          stages: [
            stage("committee", "skipped", [], { skipReason: "Camp-hosted event with no committee." }),
            stage("finance", "skipped", [], { skipReason: "No budget requested." }),
            stage("facility", "approved", [decision("u_reem", "approve", 9)]),
          ],
          outcome: "Approved",
        },
      ],
      ownerId: "u_aiko",
      staffIds: ["u_olu"],
      history: hist([[10, "u_aiko", "Submitted for review"], [9, "u_reem", "Approved facility review"], [8, "u_aiko", "Published the event"], [2, "u_aiko", "Updated the consent text"]]),
    },
    {
      ...base,
      id: "evt_photo",
      campId: "camp_alder",
      title: "Sunset photography walk",
      description: "A slow walk along the lake path with tips on phone photography.",
      status: "published",
      startsAt: A(12, "17:00"),
      endsAt: A(12, "18:30"),
      venue: { type: "other", location: "Lake path, east end" },
      hostedBy: { type: "committee", id: "cmt_social" },
      capacity: 15,
      rounds: [{ round: 1, submittedAt: ago(5), submittedBy: "u_olu", stages: allApproved("u_daniel", 3, "u_fatima", null), outcome: "Approved" }],
      ownerId: "u_olu",
      staffIds: ["u_olu"],
      history: hist([[5, "u_olu", "Submitted for review"], [2, "u_samir", "Published the event"]]),
    },
    {
      ...base,
      id: "evt_cooking",
      campId: "camp_alder",
      title: "Cooking class: Levantine mezze",
      description: "Learn hummus, fattoush and muhammara with a resident chef.",
      status: "published",
      startsAt: A(5, "18:00"),
      endsAt: A(5, "20:00"),
      venue: { type: "facility", facilityId: "fac_hall" },
      hostedBy: { type: "committee", id: "cmt_social" },
      capacity: 12,
      registrationClosesAt: A(-1, "18:00"),
      rounds: [{ round: 1, submittedAt: ago(20), submittedBy: "u_daniel", stages: allApproved("u_daniel", 18), outcome: "Approved" }],
      ownerId: "u_daniel",
      history: hist([[20, "u_daniel", "Submitted for review"], [17, "u_daniel", "Published the event"]]),
    },
    {
      ...base,
      id: "evt_basketball",
      campId: "camp_alder",
      title: "Youth basketball tournament",
      description: "Three-on-three games for ages 12 to 17. Spectators welcome.",
      status: "published",
      startsAt: A(10, "16:00"),
      endsAt: A(10, "19:00"),
      venue: { type: "facility", facilityId: "fac_court" },
      hostedBy: { type: "committee", id: "cmt_youth" },
      capacity: 48,
      rounds: [{ round: 1, submittedAt: ago(15), submittedBy: "u_aiko", stages: allApproved(null, 12), outcome: "Approved" }],
      ownerId: "u_aiko",
      history: hist([[15, "u_aiko", "Submitted for review"], [11, "u_aiko", "Published the event"]]),
    },
    {
      ...base,
      id: "evt_picnic",
      campId: "camp_alder",
      title: "Children's committee planning picnic",
      description: "An informal picnic for committee members to plan next term's activities.",
      status: "published",
      startsAt: A(7, "09:00"),
      endsAt: A(7, "11:00"),
      venue: { type: "other", location: "Central park, under the big ghaf tree" },
      hostedBy: { type: "committee", id: "cmt_children" },
      audience: "committee",
      capacity: 15,
      rounds: [{ round: 1, submittedAt: ago(6), submittedBy: "u_marta", stages: allApproved("u_marta", 4, "u_fatima", null), outcome: "Approved" }],
      ownerId: "u_marta",
      history: hist([[6, "u_marta", "Submitted for review"], [3, "u_marta", "Published the event"]]),
    },
    {
      ...base,
      id: "evt_stargazing",
      campId: "camp_alder",
      title: "Desert stargazing",
      description: "An evening with telescopes outside camp. Transport from the main gate.",
      status: "cancelled",
      startsAt: A(3, "20:00"),
      endsAt: A(3, "23:00"),
      venue: { type: "other", location: "Main gate (bus departs)" },
      hostedBy: { type: "committee", id: "cmt_social" },
      capacity: 30,
      cancelReason: "The telescope supplier cancelled and we couldn't find a replacement in time.",
      rounds: [{ round: 1, submittedAt: ago(20), submittedBy: "u_samir", stages: allApproved("u_daniel", 17, "u_fatima", null), outcome: "Approved" }],
      ownerId: "u_samir",
      history: hist([[20, "u_samir", "Submitted for review"], [16, "u_samir", "Published the event"], [1, "u_samir", "Cancelled the event", "The telescope supplier cancelled and we couldn't find a replacement in time."]]),
    },
    {
      ...base,
      id: "evt_movie",
      campId: "camp_alder",
      title: "Family movie night",
      description: "An outdoor screening of a family favourite. Bring blankets; popcorn is on us.",
      status: "committee_review",
      startsAt: A(9, "19:00"),
      endsAt: A(9, "21:30"),
      venue: { type: "facility", facilityId: "fac_hall" },
      hostedBy: { type: "committee", id: "cmt_children" },
      coHostCommitteeIds: ["cmt_social"],
      capacity: 120,
      budget: { requestedMinor: 150_000, purpose: "Screening licence and popcorn", state: "none" },
      rounds: [
        {
          round: 1,
          submittedAt: ago(2),
          submittedBy: "u_kwame",
          stages: [
            stage("committee", "in_review", [decision("u_daniel", "approve", 1, "Happy to co-host.", "cmt_social")]),
            stage("finance", "not_started"),
            stage("facility", "not_started"),
          ],
        },
      ],
      ownerId: "u_kwame",
      history: hist([[3, "u_kwame", "Created the draft"], [2, "u_kwame", "Submitted for review"], [1, "u_daniel", "Approved committee review (Social committee)"]]),
    },
    {
      ...base,
      id: "evt_bbq",
      campId: "camp_alder",
      title: "Community barbecue",
      description: "A relaxed evening barbecue with vegetarian options. Bring your own drinks.",
      status: "parallel_review",
      startsAt: A(14, "18:00"),
      endsAt: A(14, "21:00"),
      venue: { type: "facility", facilityId: "fac_park" },
      hostedBy: { type: "committee", id: "cmt_social" },
      capacity: 80,
      budget: { requestedMinor: 350_000, purpose: "Food, charcoal and grill hire", state: "none" },
      volunteerRoles: [{ id: "vr_grill", name: "Grill team", places: 3, signupIds: [] }],
      rounds: [
        {
          round: 1,
          submittedAt: ago(4),
          submittedBy: "u_samir",
          stages: [
            committeeStageFor("cmt_social", "u_daniel", 3),
            stage("finance", "approved", [decision("u_fatima", "approve", 1)]),
            stage("facility", "in_review"),
          ],
        },
      ],
      ownerId: "u_samir",
      history: hist([[4, "u_samir", "Submitted for review"], [3, "u_daniel", "Approved committee review"], [1, "u_fatima", "Approved finance review"]]),
    },
    {
      ...base,
      id: "evt_games",
      campId: "camp_alder",
      title: "Board games afternoon",
      description: "Classic and new board games for all ages. Games library provided.",
      status: "parallel_review",
      startsAt: A(13, "14:00"),
      endsAt: A(13, "17:00"),
      venue: { type: "other", location: "Clubhouse lounge" },
      hostedBy: { type: "camp" },
      capacity: 30,
      budget: { requestedMinor: 80_000, purpose: "New games for the library", state: "none" },
      rounds: [
        {
          round: 1,
          submittedAt: ago(2),
          submittedBy: "u_daniel",
          stages: [
            stage("committee", "skipped", [], { skipReason: "Camp-hosted event with no committee." }),
            stage("finance", "in_review"),
            stage("facility", "skipped", [], { skipReason: "No camp facility is booked." }),
          ],
        },
      ],
      ownerId: "u_daniel",
      history: hist([[2, "u_daniel", "Submitted for review"]]),
    },
    {
      ...base,
      id: "evt_swim",
      campId: "camp_alder",
      title: "Swimming gala",
      description: "",
      status: "draft",
      startsAt: A(16, "09:00"),
      endsAt: A(16, "12:00"),
      venue: { type: "facility", facilityId: "fac_pool" },
      hostedBy: { type: "committee", id: "cmt_children" },
      capacity: 80,
      ownerId: "u_marta",
      version: 1,
      history: hist([[1, "u_marta", "Created the draft"]]),
    },
    {
      ...base,
      id: "evt_garden_tour",
      campId: "camp_alder",
      title: "Garden tour and plant swap",
      description: "Visit five resident gardens and swap cuttings at the end.",
      status: "in_revision",
      startsAt: A(18, "08:00"),
      endsAt: A(18, "11:00"),
      venue: { type: "other", location: "Starts at House 118" },
      hostedBy: { type: "committee", id: "cmt_social" },
      capacity: 25,
      budget: { requestedMinor: 220_000, purpose: "Plant labels, pots and refreshments", state: "released", releasedAt: ago(1) },
      rounds: [
        {
          round: 1,
          submittedAt: ago(9),
          submittedBy: "u_olu",
          stages: [
            stage("committee", "returned", [decision("u_daniel", "return", 8, "Please add a route map and say how many gardens are on it.", "cmt_social")]),
            stage("finance", "not_started"),
            stage("facility", "skipped", [], { skipReason: "No camp facility is booked." }),
          ],
          outcome: "Returned by Committee review",
        },
        {
          round: 2,
          submittedAt: ago(4),
          submittedBy: "u_olu",
          stages: [
            committeeStageFor("cmt_social", "u_daniel", 3),
            stage("finance", "returned", [
              decision("u_fatima", "return", 1, "The refreshments line is higher than last year's actuals. Reduce it to AED 800 or explain the difference."),
            ]),
            stage("facility", "skipped", [], { skipReason: "No camp facility is booked." }),
          ],
          outcome: "Returned by Finance review",
        },
      ],
      ownerId: "u_olu",
      history: hist([
        [10, "u_olu", "Created the draft"],
        [9, "u_olu", "Submitted for review"],
        [8, "u_daniel", "Returned for revision", "Please add a route map and say how many gardens are on it."],
        [4, "u_olu", "Resubmitted for review"],
        [3, "u_daniel", "Approved committee review"],
        [1, "u_fatima", "Returned for revision", "The refreshments line is higher than last year's actuals. Reduce it to AED 800 or explain the difference."],
        [1, "u_fatima", "Budget hold released"],
      ]),
      version: 7,
    },
    {
      ...base,
      id: "evt_gala",
      campId: "camp_alder",
      title: "Winter gala dinner",
      description: "A seated dinner with awards for this year's volunteers.",
      status: "approved",
      startsAt: A(20, "19:30"),
      endsAt: A(20, "23:00"),
      venue: { type: "facility", facilityId: "fac_hall" },
      hostedBy: { type: "committee", id: "cmt_social" },
      capacity: 100,
      budget: { requestedMinor: 400_000, purpose: "Catering and awards", reservedMinor: 400_000, state: "reserved", reservedAt: ago(1) },
      rounds: [{ round: 1, submittedAt: ago(6), submittedBy: "u_olu", stages: allApproved("u_daniel", 1), outcome: "Approved" }],
      ownerId: "u_olu",
      history: hist([[6, "u_olu", "Submitted for review"], [4, "u_daniel", "Approved committee review"], [1, "u_fatima", "Approved finance review"], [1, "u_reem", "Approved facility review"], [1, "u_reem", "Budget reserved and Community hall booked"]]),
    },
    {
      ...base,
      id: "evt_yoga",
      campId: "camp_alder",
      title: "Sunrise yoga",
      description: "An all-levels session on the lawn. Bring a mat and water.",
      status: "published",
      startsAt: A(-1, "06:30"),
      endsAt: A(-1, "07:30"),
      venue: { type: "facility", facilityId: "fac_park" },
      hostedBy: { type: "committee", id: "cmt_social" },
      capacity: 20,
      rounds: [{ round: 1, submittedAt: ago(12), submittedBy: "u_samir", stages: allApproved("u_daniel", 9, "u_fatima"), outcome: "Approved" }],
      ownerId: "u_samir",
      staffIds: ["u_olu"],
      history: hist([[12, "u_samir", "Submitted for review"], [8, "u_samir", "Published the event"]]),
    },
    {
      ...base,
      id: "evt_cleanup",
      campId: "camp_alder",
      title: "Beach clean-up",
      description: "Gloves, bags and water provided. Transport from the main gate.",
      status: "completed",
      startsAt: A(-6, "07:00"),
      endsAt: A(-6, "10:00"),
      venue: { type: "other", location: "Jebel Ali beach" },
      hostedBy: { type: "committee", id: "cmt_environment" },
      capacity: 40,
      budget: { requestedMinor: 180_000, purpose: "Bus hire and supplies", reservedMinor: 180_000, state: "reserved", reservedAt: ago(20) },
      rounds: [{ round: 1, submittedAt: ago(25), submittedBy: "u_samir", stages: allApproved(null, 20, "u_fatima", null), outcome: "Approved" }],
      ownerId: "u_samir",
      history: hist([[25, "u_samir", "Submitted for review"], [20, "u_fatima", "Approved finance review"], [19, "u_samir", "Published the event"], [5, "u_samir", "Marked the event completed"]]),
    },
    {
      ...base,
      id: "evt_bookswap",
      campId: "camp_alder",
      title: "Book swap",
      description: "Bring a book, take a book.",
      status: "completed",
      startsAt: A(-10, "10:00"),
      endsAt: A(-10, "12:00"),
      venue: { type: "other", location: "Library corner, clubhouse" },
      hostedBy: { type: "committee", id: "cmt_youth" },
      capacity: 30,
      rounds: [
        {
          round: 1,
          submittedAt: ago(20),
          submittedBy: "u_aiko",
          stages: [
            stage("committee", "skipped", [], { skipReason: "The committee has no chair yet; the camp admin approved it." }),
            stage("finance", "skipped", [], { skipReason: "No budget requested." }),
            stage("facility", "skipped", [], { skipReason: "No camp facility is booked." }),
          ],
          outcome: "Approved",
        },
      ],
      ownerId: "u_aiko",
      history: hist([[20, "u_aiko", "Submitted for review"], [18, "u_aiko", "Published the event"], [9, "u_aiko", "Marked the event completed"]]),
    },
    {
      ...base,
      id: "evt_lantern",
      campId: "camp_alder",
      title: "Lantern walk",
      description: "An evening walk with paper lanterns made by the children.",
      status: "financial_closeout",
      startsAt: A(-20, "18:00"),
      endsAt: A(-20, "19:30"),
      venue: { type: "other", location: "Lake path loop" },
      hostedBy: { type: "committee", id: "cmt_social" },
      capacity: 60,
      budget: { requestedMinor: 120_000, purpose: "Lantern kits", reservedMinor: 120_000, state: "reserved", reservedAt: ago(35) },
      closeout: { reconciled: false },
      rounds: [{ round: 1, submittedAt: ago(40), submittedBy: "u_daniel", stages: allApproved("u_daniel", 35, "u_fatima", null), outcome: "Approved" }],
      ownerId: "u_daniel",
      history: hist([[40, "u_daniel", "Submitted for review"], [34, "u_daniel", "Published the event"], [19, "u_daniel", "Marked the event completed"], [15, "u_fatima", "Started financial closeout"]]),
    },
    {
      ...base,
      id: "evt_talent",
      campId: "camp_alder",
      title: "Talent show",
      description: "Residents of all ages on stage.",
      status: "financial_closeout",
      startsAt: A(-30, "18:00"),
      endsAt: A(-30, "21:00"),
      venue: { type: "facility", facilityId: "fac_hall" },
      hostedBy: { type: "committee", id: "cmt_social" },
      capacity: 150,
      budget: { requestedMinor: 250_000, purpose: "Stage lighting and prizes", reservedMinor: 250_000, state: "reserved", reservedAt: ago(45) },
      closeout: { reconciled: true },
      rounds: [{ round: 1, submittedAt: ago(50), submittedBy: "u_daniel", stages: allApproved("u_daniel", 45), outcome: "Approved" }],
      ownerId: "u_daniel",
      history: hist([[50, "u_daniel", "Submitted for review"], [44, "u_daniel", "Published the event"], [29, "u_daniel", "Marked the event completed"], [20, "u_fatima", "Started financial closeout"], [3, "u_fatima", "Reconciled commitments and actuals"]]),
    },
    {
      ...base,
      id: "evt_bulb",
      campId: "camp_birch",
      title: "Bulb planting morning",
      description: "Plant spring bulbs along the village green. Tools and tea provided.",
      status: "published",
      startsAt: at("camp_birch", 2, "10:00"),
      endsAt: at("camp_birch", 2, "12:00"),
      venue: { type: "facility", facilityId: "fac_green" },
      hostedBy: { type: "committee", id: "cmt_birch_garden" },
      capacity: 40,
      rounds: [{ round: 1, submittedAt: ago(10), submittedBy: "u_tom", stages: allApproved("u_tom", 7, "u_eleanor", "u_eleanor"), outcome: "Approved" }],
      ownerId: "u_tom",
      history: hist([[10, "u_tom", "Submitted for review"], [6, "u_tom", "Published the event"]]),
    },
  ];

  // Fill committee decision names and committee ids for "all approved" helper stages.
  for (const e of events)
    for (const r of e.rounds)
      for (const s of r.stages)
        for (const d of s.decisions) if (d.committeeId === "x") d.committeeId = e.hostedBy.id;

  // ---- Registrations ----
  const regs: StoredRegistration[] = [];
  let syn = 0;
  const mkReg = (
    eventId: string,
    hh: { id: string; house: string; registrant: [string, string] },
    attendees: Omit<StoredAttendee, "attendeeId">[],
    status: StoredRegistration["status"],
    createdDaysAgo: number,
    extra: Partial<StoredRegistration> = {},
  ) => {
    const id = `reg_${eventId.slice(4)}_${hh.id.replace(/^hh_/, "")}`;
    const e = events.find((x) => x.id === eventId)!;
    regs.push({
      id,
      eventId,
      campId: e.campId,
      householdId: hh.id,
      houseNumber: hh.house,
      registrantId: hh.registrant[0],
      registrantName: hh.registrant[1],
      attendees: attendees.map((a, i) => ({ ...a, attendeeId: `${id}_a${i + 1}` })),
      status,
      createdAt: ago(createdDaysAgo),
      ...(e.consentRequired ? { consentVersion: e.consentVersion, consentAcceptedAt: ago(createdDaysAgo) } : {}),
      ticketToken: tokenFor(id),
      checkIns: [],
      version: 1,
      ...extra,
    });
    return id;
  };
  const synth = (eventId: string, adults: number, children: number, status: StoredRegistration["status"], daysAgo: number, extra: Partial<StoredRegistration> = {}) => {
    const [first, last, house] = SYN_NAMES[syn % SYN_NAMES.length]!;
    syn += 1;
    const hhId = `hh_s${house}`;
    const att: Omit<StoredAttendee, "attendeeId">[] = [];
    for (let i = 0; i < adults; i++) att.push({ personId: `${hhId}_p${i}`, kind: "adult", name: i === 0 ? `${first} ${last}` : `${PARTNER_NAMES[(syn + i) % PARTNER_NAMES.length]} ${last}`, hidden: false });
    for (let i = 0; i < children; i++)
      att.push({ personId: `${hhId}_c${i}`, kind: "child", name: `${CHILD_NAMES[(syn + i) % CHILD_NAMES.length]} ${last}`, age: 5 + ((syn + i) % 8), hidden: (syn + i) % 4 === 0 });
    return mkReg(eventId, { id: hhId, house, registrant: [`${hhId}_p0`, `${first} ${last}`] }, att, status, daysAgo, extra);
  };

  const noorHh = { id: "hh_214", house: "214", registrant: ["u_noor", "Noor Haddad"] as [string, string] };
  const noor = { personId: "u_noor", kind: "adult" as const, name: "Noor Haddad", hidden: false };
  const karim = { personId: "u_karim", kind: "adult" as const, name: "Karim Haddad", hidden: false };
  const layla = { personId: "ch_layla", kind: "child" as const, name: "Layla Haddad", age: 9, hidden: false };
  const omar = { personId: "ch_omar", kind: "child" as const, name: "Omar Haddad", age: 6, hidden: true };
  const sofiaHh = { id: "hh_332", house: "332", registrant: ["u_sofia_rossi", "Sofia Rossi"] as [string, string] };
  const sofia = { personId: "u_sofia_rossi", kind: "adult" as const, name: "Sofia Rossi", hidden: false };
  const marco = { personId: "u_marco_rossi", kind: "adult" as const, name: "Marco Rossi", hidden: false };
  const giulia = { personId: "ch_giulia_rossi", kind: "child" as const, name: "Giulia Rossi", age: 7, hidden: false };

  // Spring fair: 18 of 40 taken.
  mkReg("evt_spring_fair", noorHh, [noor, karim, layla], "confirmed", 6);
  mkReg("evt_spring_fair", sofiaHh, [sofia, marco], "confirmed", 5);
  [[2, 0], [2, 1], [2, 0], [2, 2], [1, 1]].forEach(([a, c], i) => synth("evt_spring_fair", a!, c!, "confirmed", 8 - i));

  // Quiz night: full (24), waitlist Sofia (1), synthetic (2), Noor (3).
  [[4, 0], [3, 0], [4, 0], [3, 0], [2, 0], [4, 0], [4, 0]].forEach(([a, c], i) => synth("evt_quiz", a!, c!, "confirmed", 7 - i * 0.5));
  mkReg("evt_quiz", sofiaHh, [sofia, marco], "waitlisted", 3);
  synth("evt_quiz", 3, 0, "waitlisted", 2.5);
  mkReg("evt_quiz", noorHh, [noor, karim], "waitlisted", 2);
  synth("evt_quiz", 2, 0, "cancelled", 4, { cancelledAt: ago(3) });

  // Kids' art: 2 places left; consent required.
  [[1, 2], [1, 2], [1, 3], [2, 2], [1, 2]].forEach(([a, c], i) => synth("evt_kids_art", a!, c!, "confirmed", 5 - i * 0.5));

  // Pool party (in progress): partial check-ins, consent missing, hidden child, cancelled and waitlisted.
  const noorPool = mkReg("evt_pool_party", noorHh, [noor, layla, omar], "confirmed", 4, { consentVersion: 2, consentAcceptedAt: ago(1.5) });
  const fullIn = synth("evt_pool_party", 2, 1, "confirmed", 4, { consentVersion: 2, consentAcceptedAt: ago(1.8) });
  const missing = synth("evt_pool_party", 2, 1, "confirmed", 3.5, { consentVersion: 1, consentAcceptedAt: ago(3.5) });
  synth("evt_pool_party", 2, 0, "cancelled", 3, { cancelledAt: ago(1) });
  synth("evt_pool_party", 2, 0, "waitlisted", 1, { consentVersion: 2, consentAcceptedAt: ago(1) });
  void missing;
  const startPool = new Date(events.find((e) => e.id === "evt_pool_party")!.startsAt).getTime();
  for (const r of regs) {
    if (r.id === noorPool) r.checkIns.push({ id: `ci_${r.id}_1`, attendeeId: r.attendees[0]!.attendeeId, at: iso(startPool + 10 * 60_000), byId: "u_olu" });
    if (r.id === fullIn)
      r.attendees.forEach((a, i) => r.checkIns.push({ id: `ci_${r.id}_${i}`, attendeeId: a.attendeeId, at: iso(startPool + 5 * 60_000), byId: "u_olu" }));
  }

  // Cooking class (registration closed), basketball, picnic, stargazing (cancelled), yoga (ended).
  [[2, 0], [2, 0], [1, 0], [2, 0]].forEach(([a, c], i) => synth("evt_cooking", a!, c!, "confirmed", 9 - i));
  [[1, 1], [1, 2], [2, 1]].forEach(([a, c], i) => synth("evt_basketball", a!, c!, "confirmed", 6 - i));
  mkReg("evt_picnic", { id: "hh_221", house: "221", registrant: ["u_marta", "Marta Kowalski"] }, [{ personId: "u_marta", kind: "adult", name: "Marta Kowalski", hidden: false }], "confirmed", 2);
  mkReg("evt_stargazing", noorHh, [noor, karim], "confirmed", 6);
  synth("evt_stargazing", 2, 1, "confirmed", 5);
  const yogaStart = new Date(events.find((e) => e.id === "evt_yoga")!.startsAt).getTime();
  [[1, 0], [2, 0], [1, 0]].forEach(([a, c], i) => {
    const id = synth("evt_yoga", a!, c!, "confirmed", 5 - i);
    if (i < 2) {
      const r = regs.find((x) => x.id === id)!;
      r.attendees.forEach((att, j) => r.checkIns.push({ id: `ci_${id}_${j}`, attendeeId: att.attendeeId, at: iso(yogaStart + 3 * 60_000), byId: "u_olu" }));
    }
  });
  mkReg("evt_yoga", sofiaHh, [sofia], "confirmed", 4);
  mkReg("evt_basketball", sofiaHh, [sofia, giulia], "confirmed", 3);
  [[2, 1], [1, 0], [2, 2]].forEach(([a, c], i) => synth("evt_cleanup", a!, c!, "confirmed", 12 - i));
  synth("evt_bulb", 2, 1, "confirmed", 3);
  mkReg("evt_bulb", { id: "hh_b27", house: "27", registrant: ["u_ama", "Ama Osei"] }, [{ personId: "u_ama", kind: "adult", name: "Ama Osei", hidden: false }], "confirmed", 2);

  const bookings: StoredBooking[] = [
    { id: "bk_agm", campId: "camp_alder", facilityId: "fac_hall", kind: "booking", label: "Residents' association AGM", startsAt: A(10, "18:00"), endsAt: A(10, "21:00") },
    { id: "bk_pool_service", campId: "camp_alder", facilityId: "fac_pool", kind: "block", label: "Pool maintenance", startsAt: A(3, "06:00"), endsAt: A(3, "22:00") },
    { id: "bk_court_league", campId: "camp_alder", facilityId: "fac_court", kind: "booking", label: "Tennis league", startsAt: A(2, "17:00"), endsAt: A(2, "20:00") },
  ];

  return { events, registrations: regs, bookings };
}
