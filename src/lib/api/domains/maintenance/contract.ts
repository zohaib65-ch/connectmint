// Maintenance domain contract: one method per endpoint in docs/api-contract.md § Maintenance (MNT-07 reports out of scope).
import type { Session } from "../../contract";
import type {
  BulkAssignResult,
  CrewMember,
  Delivery,
  DeliveryQuery,
  EditRequestInput,
  Inbox,
  InboundReply,
  MaintenanceCategory,
  MaintenanceLink,
  MaintenanceLocation,
  MaintenanceMessage,
  MaintenanceRequest,
  NewRequestInput,
  Paged,
  Recipient,
  RequestChange,
  RequestPage,
  RequestQuery,
  RequestStatus,
  RoutingRule,
  RoutingRuleInput,
  StaffHousehold,
  StaffSubmitResult,
  TestMatchResult,
  TimelineEntry,
  TriageInput,
  Urgency,
} from "./types";

export interface MaintenanceApi {
  // GET /camps/{campId}/maintenance/categories
  maintenanceCategories(session: Session, campId: string): Promise<MaintenanceCategory[]>;
  // GET /camps/{campId}/maintenance/locations (common areas only)
  maintenanceLocations(session: Session, campId: string): Promise<MaintenanceLocation[]>;
  // GET /camps/{campId}/maintenance/households-for-staff (403 unless STF)
  maintenanceStaffHouseholds(session: Session, campId: string): Promise<StaffHousehold[]>;
  // GET /camps/{campId}/maintenance/requests?scope&queue&q&…&summary&cursor&limit
  maintenanceRequests(session: Session, campId: string, query: RequestQuery): Promise<RequestPage>;
  // POST /camps/{campId}/maintenance/requests (Idempotency-Key; 422 possible_access_code, 429 rate_limited)
  createMaintenanceRequest(
    session: Session,
    campId: string,
    input: NewRequestInput,
    idempotencyKey: string,
  ): Promise<MaintenanceRequest | StaffSubmitResult>;
  // GET /camps/{campId}/maintenance/requests/{requestId} (role projection; 404 outside the caller's reach)
  maintenanceRequest(session: Session, campId: string, requestId: string): Promise<MaintenanceRequest>;
  // PATCH /camps/{campId}/maintenance/requests/{requestId} (If-Match; requester household while submitted)
  editMaintenanceRequest(
    session: Session,
    campId: string,
    requestId: string,
    input: EditRequestInput,
    version: number,
  ): Promise<MaintenanceRequest>;
  // POST /camps/{campId}/maintenance/requests/{requestId}/cancel (If-Match; 409 already_assigned)
  cancelMaintenanceRequest(session: Session, campId: string, requestId: string, version: number): Promise<MaintenanceRequest>;
  // POST /camps/{campId}/maintenance/requests/{requestId}/status (If-Match; 409 invalid_transition, 422 note_required)
  updateMaintenanceStatus(
    session: Session,
    campId: string,
    requestId: string,
    input: { to: RequestStatus; note?: string; photoUploadIds: string[] },
    version: number,
  ): Promise<RequestChange>;
  // POST /camps/{campId}/maintenance/requests/{requestId}/assignment (If-Match; 409 assignee_inactive, request_closed)
  assignMaintenanceRequest(
    session: Session,
    campId: string,
    requestId: string,
    input: { assigneeId: string | null; note?: string },
    version: number,
  ): Promise<RequestChange>;
  // POST /camps/{campId}/maintenance/requests/bulk-assign (Idempotency-Key)
  bulkAssignMaintenance(
    session: Session,
    campId: string,
    input: { assigneeId: string; note?: string; items: { requestId: string; version: number }[] },
  ): Promise<BulkAssignResult>;
  // PATCH /camps/{campId}/maintenance/requests/{requestId}/triage (If-Match)
  triageMaintenanceRequest(
    session: Session,
    campId: string,
    requestId: string,
    input: TriageInput,
    version: number,
  ): Promise<{ request: MaintenanceRequest; entries: TimelineEntry[] }>;
  // POST /camps/{campId}/maintenance/requests/{requestId}/escalate (If-Match; 409 already_escalated)
  escalateMaintenanceRequest(session: Session, campId: string, requestId: string, reason: string, version: number): Promise<RequestChange>;
  // POST /camps/{campId}/maintenance/requests/{requestId}/reopen (If-Match; 409 reopen_window_closed)
  reopenMaintenanceRequest(session: Session, campId: string, requestId: string, reason: string, version: number): Promise<RequestChange>;
  // POST /camps/{campId}/maintenance/requests/{requestId}/confirm-resolved (If-Match)
  confirmMaintenanceResolved(session: Session, campId: string, requestId: string, version: number): Promise<RequestChange>;
  // POST /camps/{campId}/maintenance/requests/{requestId}/close (If-Match)
  closeMaintenanceRequest(
    session: Session,
    campId: string,
    requestId: string,
    note: string | undefined,
    version: number,
  ): Promise<RequestChange>;
  // GET /camps/{campId}/maintenance/requests/{requestId}/messages?visibility
  maintenanceMessages(
    session: Session,
    campId: string,
    requestId: string,
    visibility: "resident" | "internal",
  ): Promise<{ items: MaintenanceMessage[]; nextCursor: string | null }>;
  // POST /camps/{campId}/maintenance/requests/{requestId}/messages (Idempotency-Key required)
  sendMaintenanceMessage(
    session: Session,
    campId: string,
    requestId: string,
    input: { visibility: "resident" | "internal"; body: string; attachmentUploadIds: string[] },
    idempotencyKey: string,
  ): Promise<MaintenanceMessage>;
  // POST /camps/{campId}/maintenance/requests/{requestId}/photos (Idempotency-Key; 409 photo_limit_reached)
  addMaintenancePhotos(
    session: Session,
    campId: string,
    requestId: string,
    photoUploadIds: string[],
  ): Promise<{ photos: MaintenanceRequest["photos"]; entry: TimelineEntry }>;
  // GET /camps/{campId}/maintenance/requests/{requestId}/timeline (oldest first)
  maintenanceTimeline(session: Session, campId: string, requestId: string): Promise<{ items: TimelineEntry[]; nextCursor: string | null }>;
  // GET /camps/{campId}/maintenance/crew (requires maintenance.manage)
  maintenanceCrew(session: Session, campId: string): Promise<CrewMember[]>;

  // GET /camps/{campId}/maintenance/routing/rules → { items (ordered, default last), version }
  routingRules(session: Session, campId: string): Promise<{ items: RoutingRule[]; version: number }>;
  // POST /camps/{campId}/maintenance/routing/rules
  createRoutingRule(session: Session, campId: string, input: RoutingRuleInput): Promise<RoutingRule>;
  // PATCH /camps/{campId}/maintenance/routing/rules/{ruleId} (If-Match)
  updateRoutingRule(
    session: Session,
    campId: string,
    ruleId: string,
    input: Partial<RoutingRuleInput>,
    version: number,
  ): Promise<RoutingRule>;
  // DELETE /camps/{campId}/maintenance/routing/rules/{ruleId} (If-Match)
  deleteRoutingRule(session: Session, campId: string, ruleId: string, version: number): Promise<void>;
  // PUT /camps/{campId}/maintenance/routing/rules/order (If-Match: list version)
  reorderRoutingRules(
    session: Session,
    campId: string,
    ruleIds: string[],
    version: number,
  ): Promise<{ items: RoutingRule[]; version: number }>;
  // POST /camps/{campId}/maintenance/routing/test-match
  testRoutingMatch(
    session: Session,
    campId: string,
    input: { categoryId: string; location: { type: "house" | "common"; areaId?: string }; urgency: Urgency },
  ): Promise<TestMatchResult>;
  // POST /camps/{campId}/maintenance/routing/rules/{ruleId}/test-email (Idempotency-Key)
  sendRoutingTestEmail(
    session: Session,
    campId: string,
    ruleId: string,
  ): Promise<{ deliveryIds: string[]; skipped: { id: string; reason: "unverified" | "disabled" }[] }>;
  // GET /camps/{campId}/maintenance/routing/recipients
  routingRecipients(session: Session, campId: string): Promise<Paged<Recipient>>;
  // POST /camps/{campId}/maintenance/routing/recipients (409 duplicate)
  createRoutingRecipient(session: Session, campId: string, input: { name: string; email: string }): Promise<Recipient>;
  // PATCH /camps/{campId}/maintenance/routing/recipients/{recipientId} (If-Match)
  updateRoutingRecipient(
    session: Session,
    campId: string,
    recipientId: string,
    input: { name?: string; disabled?: boolean },
    version: number,
  ): Promise<Recipient>;
  // DELETE /camps/{campId}/maintenance/routing/recipients/{recipientId} (409 last_recipient_on_default)
  deleteRoutingRecipient(session: Session, campId: string, recipientId: string, version: number): Promise<void>;
  // POST /camps/{campId}/maintenance/routing/recipients/{recipientId}/resend-verification
  resendRecipientVerification(session: Session, campId: string, recipientId: string): Promise<void>;
  // GET /camps/{campId}/maintenance/routing/inboxes
  routingInboxes(session: Session, campId: string): Promise<Paged<Inbox>>;
  // POST /camps/{campId}/maintenance/routing/inboxes
  createRoutingInbox(session: Session, campId: string, input: { label: string; email: string; useAsReplyTo: boolean }): Promise<Inbox>;
  // PATCH /camps/{campId}/maintenance/routing/inboxes/{inboxId} (If-Match)
  updateRoutingInbox(
    session: Session,
    campId: string,
    inboxId: string,
    input: { label?: string; useAsReplyTo?: boolean; disabled?: boolean },
    version: number,
  ): Promise<Inbox>;
  // DELETE /camps/{campId}/maintenance/routing/inboxes/{inboxId}
  deleteRoutingInbox(session: Session, campId: string, inboxId: string, version: number): Promise<void>;
  // POST /camps/{campId}/maintenance/routing/inboxes/{inboxId}/resend-verification
  resendInboxVerification(session: Session, campId: string, inboxId: string): Promise<void>;
  // GET /camps/{campId}/maintenance/routing/deliveries
  routingDeliveries(session: Session, campId: string, query?: DeliveryQuery): Promise<Paged<Delivery>>;
  // POST /camps/{campId}/maintenance/routing/deliveries/{deliveryId}/retry
  retryRoutingDelivery(session: Session, campId: string, deliveryId: string): Promise<{ deliveryId: string }>;
  // GET /camps/{campId}/maintenance/routing/inbound
  routingInbound(session: Session, campId: string): Promise<Paged<InboundReply>>;

  // GET /maintenance-links/{token} (public; session cookie if present)
  maintenanceLink(session: Session, token: string): Promise<MaintenanceLink>;
  // POST /maintenance-links/{token}/acknowledge
  acknowledgeMaintenanceLink(session: Session, token: string): Promise<{ acknowledgedAt: string }>;
  // POST /maintenance-links/{token}/confirm
  confirmMaintenanceLink(session: Session, token: string): Promise<{ email: string; camp: { name: string } }>;
}
