// Labels and display helpers for maintenance (client-safe; no server imports).

import type { StatusKey } from "@/components/shared/display/status";
import type {
  AccessTimes,
  AccessWindow,
  DeliveryStatus,
  DeliveryType,
  MaintenanceRequest,
  RequestStatus,
  Urgency,
  VerificationStatus,
  Weekday,
} from "@/lib/api/domains/maintenance/types";

export const statusLabels: Record<RequestStatus, string> = {
  submitted: "Submitted",
  assigned: "Assigned",
  in_progress: "In progress",
  awaiting_parts_or_access: "Awaiting parts or access",
  completed: "Completed",
  closed: "Closed",
  reopened: "Reopened",
  cancelled: "Cancelled",
};

/** Status tones from screens.md § Maintenance (Cancelled is neutral, so it uses the neutral "closed" key). */
export const statusBadge: Record<RequestStatus, { status: StatusKey; label: string }> = {
  submitted: { status: "submitted", label: "Submitted" },
  assigned: { status: "assigned", label: "Assigned" },
  in_progress: { status: "in_progress", label: "In progress" },
  awaiting_parts_or_access: { status: "awaiting_parts", label: "Awaiting parts or access" },
  completed: { status: "completed", label: "Completed" },
  closed: { status: "closed", label: "Closed" },
  reopened: { status: "reopened", label: "Reopened" },
  cancelled: { status: "closed", label: "Cancelled" },
};

export const urgencyLabels: Record<Urgency, string> = { low: "Low", normal: "Normal", high: "High", emergency: "Emergency" };

/** Urgency tones: Emergency danger, High attention, Normal and Low neutral. */
export const urgencyBadge: Record<Urgency, { status: StatusKey; label: string }> = {
  emergency: { status: "overdue", label: "Emergency" },
  high: { status: "pending", label: "High urgency" },
  normal: { status: "draft", label: "Normal urgency" },
  low: { status: "draft", label: "Low urgency" },
};

export const urgencyOptions: {
  value: Urgency;
  title: string;
  description: string;
  tone: "success" | "info" | "attention" | "destructive";
}[] = [
  { value: "low", title: "Low", description: "Can wait a week", tone: "success" },
  { value: "normal", title: "Normal", description: "Within a few days", tone: "info" },
  { value: "high", title: "High", description: "Affects daily life", tone: "attention" },
  { value: "emergency", title: "Emergency", description: "Safety risk or major leak", tone: "destructive" },
];

export const weekdays: { value: Weekday; label: string; long: string }[] = [
  { value: "mon", label: "Mon", long: "Monday" },
  { value: "tue", label: "Tue", long: "Tuesday" },
  { value: "wed", label: "Wed", long: "Wednesday" },
  { value: "thu", label: "Thu", long: "Thursday" },
  { value: "fri", label: "Fri", long: "Friday" },
  { value: "sat", label: "Sat", long: "Saturday" },
  { value: "sun", label: "Sun", long: "Sunday" },
];

export const windows: { value: AccessWindow; label: string }[] = [
  { value: "morning", label: "Morning 08:00–12:00" },
  { value: "afternoon", label: "Afternoon 12:00–17:00" },
  { value: "evening", label: "Evening 17:00–20:00" },
];

const windowShort: Record<AccessWindow, string> = { morning: "mornings", afternoon: "afternoons", evening: "evenings" };

export function describeAccessTimes(t: AccessTimes): string {
  if (t.anyTime) return "Any time";
  return t.slots
    .map((s) => `${s.weekdays.map((d) => weekdays.find((w) => w.value === d)?.label ?? d).join(", ")} ${windowShort[s.window]}`)
    .join("; ");
}

export function locationText(l: MaintenanceRequest["location"]): string {
  const where = l.type === "house" ? `House ${l.houseNumber ?? ""}`.trim() : (l.areaName ?? "Common area");
  return l.details ? `${where}, ${l.details}` : where;
}

export const priorities = ["P1", "P2", "P3", "P4"] as const;

export const verificationBadge: Record<VerificationStatus, { status: StatusKey; label: string }> = {
  pending_verification: { status: "pending_verification", label: "Pending verification" },
  verified: { status: "active", label: "Verified" },
  bounced: { status: "rejected", label: "Bounced" },
  disabled: { status: "deactivated", label: "Disabled" },
};

export const deliveryBadge: Record<DeliveryStatus, { status: StatusKey; label: string }> = {
  queued: { status: "submitted", label: "Queued" },
  sent: { status: "in_progress", label: "Sent" },
  delivered: { status: "completed", label: "Delivered" },
  bounced: { status: "rejected", label: "Bounced" },
  failed: { status: "overdue", label: "Failed" },
  skipped_unverified: { status: "pending", label: "Skipped unverified" },
};

export const deliveryTypeLabels: Record<DeliveryType, string> = {
  new_request: "New request",
  status_change: "Status change",
  escalation: "Escalation",
  verification: "Verification",
  test: "Test",
  confirmation: "Request confirmation",
  assignment: "Crew assignment",
  message_reply: "Message reply",
};

export const emailTypeLabels = { new_request: "New request", status_change: "Status changes", escalation: "Escalations" } as const;

export const inboundLabels = {
  posted: "Posted to thread",
  rejected_unknown_sender: "Rejected: unknown sender",
  rejected_expired_link: "Rejected: expired link",
  attachment_quarantined: "Attachment quarantined",
  unreadable: "Could not read",
} as const;

export const inboundBadge: Record<keyof typeof inboundLabels, StatusKey> = {
  posted: "completed",
  rejected_unknown_sender: "rejected",
  rejected_expired_link: "rejected",
  attachment_quarantined: "pending",
  unreadable: "overdue",
};

export const timelineVerb = (type: string, from?: string, to?: string): string => {
  const label = (s?: string) => (s && s in statusLabels ? statusLabels[s as RequestStatus] : s);
  switch (type) {
    case "status":
      return from ? `changed the status to ${label(to)}` : `sent the request`;
    case "assignment":
      return to === "Not assigned" ? "removed the crew assignment" : `assigned it to ${to}`;
    case "priority":
      return `changed the priority from ${from} to ${to}`;
    case "schedule":
      return to === "Not scheduled" ? "cleared the scheduled visit" : `scheduled a visit for ${to}`;
    case "escalation":
      return "updated the escalation";
    case "reopen":
      return "reopened the request";
    case "photo":
      return "added photos";
    default:
      return "updated the request";
  }
};

export const MAX_PHOTOS = 6;
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/heic", "image/webp"];
