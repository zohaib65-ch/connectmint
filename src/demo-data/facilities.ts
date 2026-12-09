// Facilities demo data (FAC-01…05). Dates are day offsets from today in the camp time zone; the mock turns them into
// real dates when the store is built. Stephanie covers every facility status, a booking that needs approval, two
// overlapping requests and a slot another household takes while you book. Cedar Reach has no facilities (empty
// state) and Dune Ridge is on Starter (PlanGate).

import type { BlockReason, BookingRules, BookingStatus, EquipmentStatus, FacilityStatus, FacilityType, OpeningHours } from "@/lib/api/domains/facilities/types";

const daily = (opens: string, closes: string, closedDays: number[] = []): OpeningHours[] =>
  [1, 2, 3, 4, 5, 6, 7].map((weekday) => (closedDays.includes(weekday) ? { weekday, closed: true } : { weekday, closed: false, opens, closes }));

const rules = (r: Partial<BookingRules>): BookingRules => ({
  requiresApproval: false,
  approvalExpiry: "48h",
  minNoticeHours: 1,
  maxDaysAhead: 14,
  minDurationMinutes: 60,
  maxDurationMinutes: 120,
  bufferMinutes: 0,
  maxActiveBookingsPerHousehold: 2,
  cancellationCutoffHours: 2,
  ...r,
});

export type FacilitySeed = {
  id: string;
  campId: string;
  name: string;
  type: FacilityType;
  status: FacilityStatus;
  capacity: number;
  maxGuests: number;
  description?: string;
  location?: string;
  photo?: string;
  maintenanceNote?: string;
  reopensInDays?: number;
  slotMinutes: number;
  hours: OpeningHours[];
  rules: BookingRules;
  rulesText: string;
  equipment: { id: string; name: string; quantity: number; status: EquipmentStatus; note?: string }[];
  setup: { hoursSet: boolean; rulesSet: boolean };
};

export const facilitySeeds: FacilitySeed[] = [
  {
    id: "fac_hall",
    campId: "camp_alder",
    name: "Community hall",
    type: "hall",
    status: "active",
    capacity: 120,
    maxGuests: 100,
    description: "The main hall in the clubhouse, with a kitchenette and a small stage. Good for parties, talks and community events.",
    location: "Clubhouse, ground floor",
    photo: "/mock/facilities/hall.svg",
    slotMinutes: 60,
    hours: daily("08:00", "22:00"),
    rules: rules({ requiresApproval: true, minNoticeHours: 24, maxDaysAhead: 60, minDurationMinutes: 60, maxDurationMinutes: 240, bufferMinutes: 30, maxActiveBookingsPerHousehold: 1, cancellationCutoffHours: 24 }),
    rulesText: "Leave the hall as you found it: tables stacked, floor swept and rubbish taken to the bins behind the clubhouse. No amplified music after 21:00. Children must be supervised by an adult at all times.",
    equipment: [
      { id: "eq_hall_tables", name: "Folding tables", quantity: 20, status: "available" },
      { id: "eq_hall_chairs", name: "Chairs", quantity: 100, status: "available" },
      { id: "eq_hall_sound", name: "Sound system with two microphones", quantity: 1, status: "available" },
      { id: "eq_hall_projector", name: "Projector and screen", quantity: 1, status: "in_repair", note: "The bulb is on order. Expected back next week." },
    ],
    setup: { hoursSet: true, rulesSet: true },
  },
  {
    id: "fac_tennis",
    campId: "camp_alder",
    name: "Tennis court 1",
    type: "sports_court",
    status: "active",
    capacity: 4,
    maxGuests: 4,
    description: "Floodlit hard court next to the playground.",
    location: "Sports area, north gate",
    photo: "/mock/facilities/court.svg",
    slotMinutes: 60,
    hours: daily("06:00", "22:00"),
    rules: rules({ minNoticeHours: 1, maxDaysAhead: 14, minDurationMinutes: 60, maxDurationMinutes: 120, maxActiveBookingsPerHousehold: 2, cancellationCutoffHours: 2 }),
    rulesText: "Non-marking shoes only. Switch off the floodlights when you leave. Bookings are for residents and up to three guests.",
    equipment: [
      { id: "eq_tennis_net", name: "Net and posts", quantity: 1, status: "available" },
      { id: "eq_tennis_lights", name: "Floodlights", quantity: 4, status: "available" },
    ],
    setup: { hoursSet: true, rulesSet: true },
  },
  {
    id: "fac_pool",
    campId: "camp_alder",
    name: "Family pool",
    type: "pool",
    status: "limited",
    capacity: 40,
    maxGuests: 10,
    description: "Outdoor pool with a shallow children's end. A lifeguard is on duty at weekends.",
    location: "Clubhouse garden",
    photo: "/mock/facilities/pool.svg",
    slotMinutes: 60,
    hours: daily("07:00", "20:00"),
    rules: rules({ minNoticeHours: 2, maxDaysAhead: 14, minDurationMinutes: 60, maxDurationMinutes: 180, maxActiveBookingsPerHousehold: 2, cancellationCutoffHours: 12 }),
    rulesText: "Shower before swimming. No glass by the pool. Children under 12 must be accompanied by an adult in the water.",
    equipment: [
      { id: "eq_pool_chair", name: "Lifeguard chair", quantity: 1, status: "available" },
      { id: "eq_pool_loungers", name: "Sun loungers", quantity: 12, status: "out_of_service", note: "The straps are broken. New loungers are ordered." },
      { id: "eq_pool_umbrellas", name: "Shade umbrellas", quantity: 6, status: "out_of_service", note: "Waiting for replacement canopies." },
    ],
    setup: { hoursSet: true, rulesSet: true },
  },
  {
    id: "fac_meeting",
    campId: "camp_alder",
    name: "Meeting room B",
    type: "meeting_room",
    status: "closed_maintenance",
    capacity: 12,
    maxGuests: 12,
    description: "Quiet room with a large table and a wall screen.",
    location: "Clubhouse, first floor",
    maintenanceNote: "The air conditioning is being replaced.",
    reopensInDays: 7,
    slotMinutes: 30,
    hours: daily("08:00", "20:00", [5]),
    rules: rules({ minNoticeHours: 2, maxDaysAhead: 30, minDurationMinutes: 30, maxDurationMinutes: 180, cancellationCutoffHours: 2 }),
    rulesText: "Keep the room tidy and return the remote to the drawer.",
    equipment: [{ id: "eq_meet_screen", name: "Wall screen with HDMI", quantity: 1, status: "available" }],
    setup: { hoursSet: true, rulesSet: true },
  },
  {
    id: "fac_bbq",
    campId: "camp_alder",
    name: "BBQ area",
    type: "bbq_area",
    status: "inactive",
    capacity: 30,
    maxGuests: 30,
    slotMinutes: 60,
    hours: daily("00:00", "00:00", [1, 2, 3, 4, 5, 6, 7]),
    rules: rules({}),
    rulesText: "",
    equipment: [],
    setup: { hoursSet: false, rulesSet: false },
  },
  {
    id: "fac_b_hall",
    campId: "camp_birch",
    name: "Village hall",
    type: "hall",
    status: "active",
    capacity: 60,
    maxGuests: 50,
    location: "Birch Lane",
    slotMinutes: 60,
    hours: daily("09:00", "21:00", [7]),
    rules: rules({ maxDurationMinutes: 180 }),
    rulesText: "Lock the side door when you leave.",
    equipment: [{ id: "eq_b_tables", name: "Tables", quantity: 10, status: "available" }],
    setup: { hoursSet: true, rulesSet: true },
  },
];

export type BookingSeed = {
  id: string;
  facilityId: string;
  day: number;
  start: string;
  end: string;
  householdId: string;
  bookedById: string;
  guests: number;
  purpose: string;
  status: BookingStatus;
  reason?: string;
  equipmentIds?: string[];
  /** Approving this request races a confirmed booking made for another household (409 slot_taken). */
  raceOnApprove?: boolean;
};

export const bookingSeeds: BookingSeed[] = [
  { id: "bk_tennis_priya", facilityId: "fac_tennis", day: 1, start: "18:00", end: "19:00", householdId: "hh_305", bookedById: "u_priya", guests: 2, purpose: "Doubles practice", status: "confirmed" },
  { id: "bk_tennis_karim", facilityId: "fac_tennis", day: 2, start: "17:00", end: "18:00", householdId: "hh_214", bookedById: "u_karim", guests: 2, purpose: "Lesson with a friend", status: "confirmed" },
  { id: "bk_hall_reem", facilityId: "fac_hall", day: 3, start: "10:00", end: "12:00", householdId: "hh_330", bookedById: "u_reem", guests: 35, purpose: "Children's art morning for the street", status: "pending_approval", equipmentIds: ["eq_hall_tables", "eq_hall_chairs"] },
  { id: "bk_hall_kwame", facilityId: "fac_hall", day: 3, start: "11:00", end: "13:00", householdId: "hh_310", bookedById: "u_kwame", guests: 20, purpose: "Book club lunch", status: "pending_approval" },
  { id: "bk_hall_priya", facilityId: "fac_hall", day: 5, start: "15:00", end: "17:00", householdId: "hh_305", bookedById: "u_priya", guests: 40, purpose: "Birthday party", status: "pending_approval", equipmentIds: ["eq_hall_sound"], raceOnApprove: true },
  { id: "bk_hall_noor", facilityId: "fac_hall", day: 1, start: "08:00", end: "10:00", householdId: "hh_214", bookedById: "u_noor", guests: 25, purpose: "Coffee morning for new neighbours", status: "confirmed", equipmentIds: ["eq_hall_tables"] },
  { id: "bk_pool_past", facilityId: "fac_pool", day: -3, start: "10:00", end: "11:00", householdId: "hh_214", bookedById: "u_noor", guests: 4, purpose: "Swimming with cousins", status: "confirmed" },
  { id: "bk_hall_declined", facilityId: "fac_hall", day: 8, start: "18:00", end: "21:00", householdId: "hh_214", bookedById: "u_noor", guests: 60, purpose: "Family dinner", status: "declined", reason: "The hall is reserved for the camp's community dinner that evening." },
  { id: "bk_tennis_camp", facilityId: "fac_tennis", day: 4, start: "07:00", end: "08:00", householdId: "hh_214", bookedById: "u_karim", guests: 2, purpose: "Morning game", status: "cancelled_by_camp", reason: "The court is being resurfaced that morning." },
  { id: "bk_pool_other", facilityId: "fac_pool", day: 2, start: "16:00", end: "17:00", householdId: "hh_156", bookedById: "u_lucas", guests: 6, purpose: "Swim club practice", status: "confirmed" },
];

/** The slot another household books between your availability read and your submit (FAC-02 409 slot_taken). */
export const raceSlot = { facilityId: "fac_tennis", day: 1, start: "19:00", householdId: "hh_305", bookedById: "u_priya" };

export type BlockSeed = { id: string; campId: string; facilityIds: string[]; startDay: number; endDay: number; allDay: boolean; from?: string; to?: string; reason: BlockReason; note?: string; createdById: string };

export const blockSeeds: BlockSeed[] = [
  { id: "blk_pool", campId: "camp_alder", facilityIds: ["fac_pool"], startDay: 6, endDay: 6, allDay: true, reason: "maintenance", note: "Pool maintenance: filter cleaning.", createdById: "u_tariq" },
  { id: "blk_tennis", campId: "camp_alder", facilityIds: ["fac_tennis"], startDay: 3, endDay: 3, allDay: false, from: "14:00", to: "16:00", reason: "cleaning", createdById: "u_tariq" },
];

