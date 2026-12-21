// Connect Marketplace rules as data (shared by the mock and the consent screens): which scopes each kind of request
// shares, and the request flow (who may do what in each status, and where it leads).

import type { GrantScope, RequestAction, RequestKind, RequestRole, RequestStatus } from "./types";

/** Exactly what the requester consents to share with the provider for each kind of request. */
export const REQUEST_SCOPES: Record<RequestKind, GrantScope[]> = {
  event_vendor: ["event_details", "service_request", "status_updates", "invoices"],
  resident: ["contact_name", "service_request", "status_updates", "invoices"],
  household: ["service_address", "service_request", "schedule_updates", "invoices"],
};
/** A transport link shares the minimum for the assigned route; the provider shares its driver and vehicle back. */
export const TRANSPORT_SCOPES: GrantScope[] = ["route_stops", "pickup_times", "rider_counts", "driver_vehicle", "invoices"];

/** Never shared through any grant. Shown on consent screens so people know. */
export const NEVER_SHARED = {
  campconnect: ["Camp member lists", "Children's names, ages, photos and guardians", "Other residents' requests", "Committee conversations"],
  homeconnect: ["Family members and their details", "Your staff records and payroll", "Conversations", "Grocery and spending records"],
};

export const REQUEST_FLOW: Record<RequestStatus, Partial<Record<RequestRole, RequestAction[]>>> = {
  requested: { provider: ["submit_quote", "decline"], requester: ["cancel"] },
  quoted: { requester: ["approve_quote", "decline_quote"], provider: ["submit_quote"] },
  booked: { provider: ["assign", "start", "post_update"], requester: ["cancel"] },
  in_progress: { provider: ["post_update", "complete"] },
  completed: { requester: ["verify"], provider: ["post_update"] },
  verified: { provider: ["send_invoice"] },
  invoiced: { requester: ["record_payment"] },
  paid: { requester: ["close_budget", "review"] },
  declined: {},
  cancelled: {},
};

export const REQUEST_TRANSITION: Partial<Record<RequestAction, RequestStatus>> = {
  submit_quote: "quoted",
  decline: "declined",
  cancel: "cancelled",
  approve_quote: "booked",
  decline_quote: "declined",
  start: "in_progress",
  complete: "completed",
  verify: "verified",
  send_invoice: "invoiced",
  record_payment: "paid",
};

/** Actions a requester may still take after the grant ends: they only touch the requester's own records. */
export const AFTER_REVOKE: RequestAction[] = ["close_budget", "review"];
