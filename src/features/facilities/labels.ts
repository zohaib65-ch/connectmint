// Facilities labels and status maps (one place for every screen).
import type { StatusKey } from "@/components/shared/display/status";
import type { BlockReason, BookingRules, BookingStatus, EquipmentStatus, FacilityStatus, FacilityType, SlotState } from "@/lib/api/domains/facilities/types";
import { formatInZone } from "@/lib/format/date";

export const facilityTypeLabel: Record<FacilityType, string> = {
  hall: "Hall",
  sports_court: "Sports court",
  pool: "Pool",
  meeting_room: "Meeting room",
  bbq_area: "BBQ area",
  playground: "Playground",
  other: "Other",
};
export const facilityTypeOptions = Object.entries(facilityTypeLabel).map(([value, label]) => ({ value, label }));

export const facilityStatusBadge: Record<FacilityStatus, { status: StatusKey; label?: string }> = {
  active: { status: "active", label: "Open" },
  limited: { status: "limited" },
  closed_maintenance: { status: "closed_maintenance" },
  inactive: { status: "inactive", label: "Draft" },
};

export const equipmentStatusBadge: Record<EquipmentStatus, { status: StatusKey }> = {
  available: { status: "available" },
  in_repair: { status: "in_repair" },
  out_of_service: { status: "out_of_service" },
};
export const equipmentStatusOptions = [
  { value: "available", label: "Available" },
  { value: "in_repair", label: "In repair" },
  { value: "out_of_service", label: "Out of service" },
];

export const bookingStatusBadge: Record<BookingStatus, { status: StatusKey; label?: string }> = {
  confirmed: { status: "confirmed" },
  pending_approval: { status: "pending" },
  declined: { status: "declined" },
  cancelled: { status: "cancelled" },
  cancelled_by_camp: { status: "cancelled_by_camp" },
  expired: { status: "expired" },
  completed: { status: "completed" },
};

/** Slot states: a text label in every slot (never colour alone). */
export const slotStyle: Record<SlotState, { label: string; className: string }> = {
  free: { label: "Free", className: "border-primary/40 bg-card hover:bg-primary/10" },
  booked: { label: "Booked", className: "bg-muted text-muted-foreground" },
  pending: { label: "Pending", className: "bg-attention-soft text-foreground" },
  blocked: { label: "Blocked", className: "bg-destructive-soft text-foreground" },
  closed: { label: "Closed", className: "bg-muted/60 text-muted-foreground" },
  mine: { label: "Yours", className: "border-primary bg-primary/10 text-foreground" },
};

export const blockReasonLabel: Record<BlockReason, string> = {
  maintenance: "Maintenance",
  camp_event: "Camp event",
  cleaning: "Cleaning",
  weather: "Weather",
  other: "Other",
};
export const blockReasonOptions = Object.entries(blockReasonLabel).map(([value, label]) => ({ value, label }));

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** A local "YYYY-MM-DD" date as "Tue 3 Mar" (never shifted by time zone). */
export const fmtDate = (date: string, format: "date" | "dateLong" | "weekday" = "date") => formatInZone(`${date}T12:00:00Z`, format, "UTC");
export const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const isoWeekday = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
};
export const mondayOf = (date: string) => addDays(date, 1 - isoWeekday(date));
export const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const fromMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export const durationText = (minutes: number) => {
  if (minutes < 60) return `${minutes} minutes`;
  const h = minutes / 60;
  return Number.isInteger(h) ? `${h} ${h === 1 ? "hour" : "hours"}` : `${h.toFixed(1)} hours`;
};

/** The derived limits shown under the facility's rules. */
export function ruleLines(r: BookingRules): string[] {
  return [
    r.minNoticeHours ? `Book at least ${durationText(r.minNoticeHours * 60)} ahead` : "Book any time before it starts",
    `Up to ${r.maxDaysAhead} days ahead`,
    r.minDurationMinutes === r.maxDurationMinutes ? `${durationText(r.minDurationMinutes)} per booking` : `${durationText(r.minDurationMinutes)} to ${durationText(r.maxDurationMinutes)} per booking`,
    `${r.maxActiveBookingsPerHousehold} active ${r.maxActiveBookingsPerHousehold === 1 ? "booking" : "bookings"} per household`,
    r.cancellationCutoffHours ? `Cancel up to ${durationText(r.cancellationCutoffHours * 60)} before` : "Cancel any time before it starts",
  ];
}

export const approvalExpiryOptions = [
  { value: "24h", label: "24 hours" },
  { value: "48h", label: "48 hours" },
  { value: "72h", label: "72 hours" },
  { value: "2h_before", label: "Until 2 hours before the start" },
];
export const minNoticeOptions = [0, 1, 2, 4, 12, 24, 48].map((h) => ({ value: String(h), label: h === 0 ? "None" : durationText(h * 60) }));
export const cutoffOptions = [0, 2, 12, 24, 48].map((h) => ({ value: String(h), label: h === 0 ? "Any time" : `${durationText(h * 60)} before` }));
export const bufferOptions = [0, 15, 30, 60].map((m) => ({ value: String(m), label: m === 0 ? "No buffer" : durationText(m) }));
export const slotOptions = [15, 30, 60].map((m) => ({ value: String(m), label: durationText(m) }));
export const durationOptions = (slot: number) =>
  Array.from({ length: Math.floor(480 / slot) }, (_, i) => (i + 1) * slot)
    .filter((m) => m >= 30)
    .map((m) => ({ value: String(m), label: durationText(m) }));

/** "Fri 6 Mar" for an ISO instant in the camp zone. */
export const fmtInstant = (iso: string, timeZone: string) => `${formatInZone(iso, "date", timeZone)}, ${formatInZone(iso, "time", timeZone)}`;
