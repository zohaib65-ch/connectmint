// Connect Marketplace labels and status mapping. Feature code passes status keys; the design system picks colours.

import type { StatusKey } from "@/components/shared/display/status";
import type { GrantScope, GrantStatus, ModerationAction, ModerationStatus, ProviderKind, RequestAction, RequestKind, RequestStatus, VerificationStatus } from "@/lib/api/domains/connect/types";

export const requestBadge = {
  requested: { status: "requested", label: "Waiting for a quote" },
  quoted: { status: "pending", label: "Quote to approve" },
  booked: { status: "scheduled", label: "Booked" },
  in_progress: { status: "in_progress", label: "In progress" },
  completed: { status: "awaiting_verification", label: "Done, to verify" },
  verified: { status: "verified", label: "Verified" },
  invoiced: { status: "sent", label: "Invoiced" },
  paid: { status: "paid", label: "Paid" },
  declined: { status: "declined", label: "Declined" },
  cancelled: { status: "cancelled", label: "Cancelled" },
} as const satisfies Record<RequestStatus, { status: StatusKey; label: string }>;

export const actionLabel: Record<RequestAction, string> = {
  submit_quote: "Send quote",
  decline: "Decline request",
  cancel: "Cancel request",
  approve_quote: "Approve quote",
  decline_quote: "Decline quote",
  assign: "Schedule and assign",
  start: "Start work",
  post_update: "Post update",
  complete: "Mark complete",
  verify: "Verify completion",
  send_invoice: "Send invoice",
  record_payment: "Record payment",
  close_budget: "Close event budget",
  review: "Leave a review",
};
/** Steps that need a form; the rest only confirm. */
export const actionNeedsForm: RequestAction[] = ["submit_quote", "assign", "post_update", "send_invoice", "record_payment", "review"];
export const actionDanger: RequestAction[] = ["decline", "cancel", "decline_quote"];

export const kindLabel: Record<RequestKind, string> = { event_vendor: "Event vendor", resident: "Resident request", household: "Household service" };

export const scopeLabel: Record<GrantScope, string> = {
  event_details: "Event name, date and budget line",
  contact_name: "Your name (first name and initial)",
  service_request: "What you asked for and the agreed scope",
  service_address: "The service address",
  status_updates: "Status updates both ways",
  schedule_updates: "Schedule and service updates",
  invoices: "Quotes and invoices",
  route_stops: "Route stops",
  pickup_times: "Pickup times",
  rider_counts: "How many riders board at each stop (counts only)",
  driver_vehicle: "Assigned driver and vehicle (shared back)",
  staff_schedule_times: "Staff working times",
  staff_names: "Staff names",
  staff_leave: "Staff leave",
};

export const grantBadge = {
  active: { status: "active", label: "Active" },
  revoked: { status: "revoked", label: "Revoked" },
  expired: { status: "expired", label: "Expired" },
} as const satisfies Record<GrantStatus, { status: StatusKey; label: string }>;

export const moderationBadge = {
  approved: { status: "approved", label: "Approved" },
  pending: { status: "pending", label: "Waiting for approval" },
  hidden: { status: "hidden", label: "Hidden" },
} as const satisfies Record<ModerationStatus, { status: StatusKey; label: string }>;
export const moderationActionLabel: Record<ModerationAction, string> = { approve: "Approve", hide: "Hide", dismiss_reports: "Dismiss reports", verify: "Verify provider", reject_verification: "Reject verification" };
export const verificationLabel: Record<VerificationStatus, string> = { none: "Not verified", requested: "Verification requested", verified: "Verified" };
export const providerKindLabel: Record<ProviderKind, string> = { company: "Company", agency: "Staffing agency", sole_trader: "Independent" };
export const suiteLabel = { campconnect: "CampConnect", homeconnect: "HomeConnect", businessconnect: "BusinessConnect" } as const;
export const vehicleBadge = {
  ok: { status: "active", label: "Roadworthy" },
  due: { status: "late", label: "Service due" },
  off_road: { status: "out_of_service", label: "Off the road" },
} as const satisfies Record<"ok" | "due" | "off_road", { status: StatusKey; label: string }>;
