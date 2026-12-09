// Facilities domain shapes (docs/api-contract.md § Facilities). Times of day are "HH:mm" in the camp time zone;
// dates are "YYYY-MM-DD". Residents never receive booker identity for other households.

export type FacilityType = "hall" | "sports_court" | "pool" | "meeting_room" | "bbq_area" | "playground" | "other";
export type FacilityStatus = "active" | "limited" | "closed_maintenance" | "inactive";
export type EquipmentStatus = "available" | "in_repair" | "out_of_service";
export type ApprovalExpiry = "24h" | "48h" | "72h" | "2h_before";

export type Equipment = { id: string; name: string; quantity: number; status: EquipmentStatus; note?: string };

export type BookingRules = {
  requiresApproval: boolean;
  approvalExpiry: ApprovalExpiry;
  minNoticeHours: number;
  maxDaysAhead: number;
  minDurationMinutes: number;
  maxDurationMinutes: number;
  bufferMinutes: number;
  maxActiveBookingsPerHousehold: number;
  cancellationCutoffHours: number;
};

export type OpeningHours = { weekday: number; closed: boolean; opens?: string; closes?: string };

export type FacilitySummary = {
  id: string;
  name: string;
  type: FacilityType;
  photoUrl?: string;
  capacity: number;
  status: FacilityStatus;
  requiresApproval: boolean;
  maintenanceNote?: string;
  reopensOn?: string;
  equipmentOutOfService: number;
  /** Proposed: equipment names and statuses for the directory cards. */
  equipment: Pick<Equipment, "name" | "status">[];
  availableForQuery?: boolean;
};

export type UpcomingBlock = { startDate: string; endDate: string; allDay: boolean; from?: string; to?: string; reason: BlockReason; note?: string };

export type Facility = Omit<FacilitySummary, "equipment"> & {
  description?: string;
  location?: string;
  maxGuests: number;
  hours: OpeningHours[];
  slotMinutes: number;
  rules: BookingRules;
  rulesText: string;
  equipment: Equipment[];
  upcomingBlocks: UpcomingBlock[];
  setup: { hoursSet: boolean; rulesSet: boolean };
  /** Book allowed for the caller, or the reason it isn't (access.blocked: household limit, closed, not a resident). */
  booking: { eligible: boolean; canBook: boolean; blockedReason?: string; activeBookings: number };
  /** Proposed: published camp events the caller may link a booking to. */
  linkableEvents: { id: string; title: string; date: string }[];
  canManage: boolean;
  version: number;
};

export type SlotState = "free" | "booked" | "pending" | "blocked" | "closed" | "mine";
export type Slot = { start: string; end: string; state: SlotState; bookingId?: string; booker?: { name: string; houseNumber: string }; blockReason?: string };
export type AvailabilityDay = { date: string; open: boolean; opens?: string; closes?: string; slots: Slot[] };
export type Availability = { timeZone: string; slotMinutes: number; days: AvailabilityDay[] };

export type BookingStatus = "confirmed" | "pending_approval" | "declined" | "cancelled" | "cancelled_by_camp" | "expired" | "completed";

export type Booking = {
  id: string;
  facility: { id: string; name: string };
  date: string;
  start: string;
  end: string;
  startsAt: string;
  endsAt: string;
  guests: number;
  purpose: string;
  /** Proposed: equipment the household plans to use (information only) and the camp event the booking is for. */
  equipment: { id: string; name: string }[];
  event?: { id: string; title: string };
  status: BookingStatus;
  bookedBy: { id: string; name: string };
  householdId: string;
  createdAt: string;
  expiresAt?: string;
  cancellableUntil: string;
  reason?: string;
  note?: string;
  version: number;
};

export type BookingHistory = { status: BookingStatus | "requested"; at: string; actor?: { name: string }; reason?: string };
export type BookingDetail = Booking & { history: BookingHistory[] };
export type ManagedBooking = Booking & { booker: { name: string; houseNumber: string }; overlapsPending: boolean };

export type BookingInput = {
  date: string;
  start: string;
  end: string;
  guests: number;
  purpose: string;
  acceptRules: true;
  equipmentIds: string[];
  eventId?: string;
};

export type BlockReason = "maintenance" | "camp_event" | "cleaning" | "weather" | "other";

export type Block = {
  id: string;
  facilities: { id: string; name: string }[];
  startDate: string;
  endDate: string;
  allDay: boolean;
  from?: string;
  to?: string;
  reason: BlockReason;
  note?: string;
  createdBy: { name: string };
  createdAt: string;
};

export type BlockInput = { facilityIds: string[]; startDate: string; endDate: string; allDay: boolean; from?: string; to?: string };

export type FacilityQuery = {
  q?: string;
  type?: FacilityType;
  minCapacity?: number;
  equipment?: string;
  availableOn?: string;
  from?: string;
  durationMinutes?: number;
  includeInactive?: boolean;
};

export type FacilityPatch = Partial<{
  name: string;
  type: FacilityType;
  description: string;
  location: string;
  capacity: number;
  maxGuests: number;
  rules: BookingRules;
  rulesText: string;
  slotMinutes: number;
  photoUploadId: string;
}>;

export type FacilityAuditEntry = { id: string; at: string; actor: { name: string }; action: string; detail?: string };
