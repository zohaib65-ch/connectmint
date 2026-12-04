// Maintenance domain shapes (docs/api-contract.md § Maintenance).

export type RequestStatus =
  "submitted" | "assigned" | "in_progress" | "awaiting_parts_or_access" | "completed" | "closed" | "reopened" | "cancelled";

export type Urgency = "low" | "normal" | "high" | "emergency";
export type Priority = "P1" | "P2" | "P3" | "P4";
export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export type AccessWindow = "morning" | "afternoon" | "evening";

export type AccessTimes = { anyTime: boolean; slots: { weekdays: Weekday[]; window: AccessWindow }[] };

export type RequestLocation = {
  type: "house" | "common";
  houseNumber?: string;
  areaId?: string;
  areaName?: string;
  details?: string;
};

export type RequestPhoto = { uploadId: string; url: string; thumbUrl: string };

export type ScheduledVisit = { date: string; start: string; end: string };

/** What the caller may do now. The server computes it per viewer; the UI only mirrors it. */
export type RequestAction =
  | "message"
  | "internal_note"
  | "update_status"
  | "cancel"
  | "edit"
  | "confirm_resolved"
  | "reopen"
  | "add_photos"
  | "assign"
  | "triage"
  | "escalate"
  | "clear_escalation"
  | "close";

export type ViewerRole = "household" | "crew" | "coordinator";

export type MaintenanceRequest = {
  id: string;
  reference: string;
  status: RequestStatus;
  category: { id: string; name: string };
  location: RequestLocation;
  urgency: Urgency;
  /** Crew and coordinators only. */
  priority?: Priority;
  description: string;
  photos: RequestPhoto[];
  accessTimes: AccessTimes;
  someoneHome: boolean;
  accessNotes?: string;
  /** Crew get firstName and houseNumber only. */
  requester: { firstName: string; houseNumber: string; name?: string };
  assignee?: { id: string; name: string; avatarUrl?: string };
  scheduledVisit?: ScheduledVisit;
  overdue: boolean;
  escalated: boolean;
  completedAt?: string;
  reopenUntil?: string;
  allowedTransitions: RequestStatus[];
  allowedActions: RequestAction[];
  /** Why reopen is unavailable for the requester household (window closed), when it applies. */
  reopenBlockedReason?: string;
  viewerRole: ViewerRole;
  unreadCount: number;
  version: number;
  createdAt: string;
  updatedAt: string;
};

export type TimelineEntry = {
  id: string;
  type: "status" | "assignment" | "priority" | "schedule" | "escalation" | "reopen" | "photo";
  from?: string;
  to?: string;
  note?: string;
  actor: { id: string; name: string; role: string };
  occurredAt: string;
};

export type MaintenanceMessage = {
  id: string;
  visibility: "resident" | "internal";
  body: string;
  attachments: { uploadId: string; url: string; name: string; contentType: string; size: number }[];
  author: { id?: string; name: string; role: string };
  via: "app" | "email";
  createdAt: string;
};

export type MaintenanceCategory = { id: string; name: string; description?: string; active: boolean };
export type MaintenanceLocation = { id: string; name: string };
export type StaffHousehold = { householdId: string; houseNumber: string };

export type RequestScope = "household" | "assigned" | "all";
export type RequestQueue = "unassigned" | "open" | "overdue" | "escalated" | "awaiting" | "completed" | "cancelled" | "today" | "all";

export type RequestQuery = {
  scope: RequestScope;
  queue?: RequestQueue;
  q?: string;
  categoryId?: string;
  urgency?: Urgency;
  priority?: Priority;
  assigneeId?: string;
  locationType?: "house" | "common";
  areaId?: string;
  from?: string;
  to?: string;
  sort?: string;
  summary?: boolean;
  cursor?: string;
  limit?: number;
};

export type QueueSummary = { unassigned: number; overdue: number; escalated: number; awaiting: number };

export type RequestPage = {
  items: MaintenanceRequest[];
  nextCursor: string | null;
  total: number;
  summary?: QueueSummary;
  /** Counts per tab for the caller's scope (household: open/completed/cancelled; assigned: today/open/awaiting/completed). */
  counts?: Partial<Record<RequestQueue, number>>;
};

export type NewRequestInput = {
  householdId?: string;
  categoryId: string;
  description: string;
  location: { type: "house" | "common"; areaId?: string; details?: string };
  urgency: Urgency;
  photoUploadIds: string[];
  accessTimes: AccessTimes;
  someoneHome: boolean;
  accessNotes?: string;
};

export type StaffSubmitResult = { id: string; reference: string; houseNumber: string };

export type EditRequestInput = {
  description?: string;
  locationDetails?: string;
  accessTimes?: AccessTimes;
  someoneHome?: boolean;
  accessNotes?: string;
};

export type RequestChange = { request: MaintenanceRequest; entry: TimelineEntry };

export type TriageInput = { priority?: Priority; scheduledVisit?: ScheduledVisit | null; escalated?: false };

export type BulkAssignResult = { results: { requestId: string; reference: string; ok: boolean; code?: string; detail?: string }[] };

export type CrewMember = {
  id: string;
  name: string;
  avatarUrl?: string;
  active: boolean;
  open: number;
  inProgress: number;
  overdue: number;
};

// Routing

export type EmailType = "new_request" | "status_change" | "escalation";
export type VerificationStatus = "pending_verification" | "verified" | "bounced" | "disabled";

export type RoutingRule = {
  id: string;
  name: string;
  position: number;
  isDefault: boolean;
  conditions: { categoryIds: string[]; locations: string[]; urgencies: Urgency[] };
  recipientIds: string[];
  inboxIds: string[];
  escalationRecipientIds: string[];
  emailTypes: EmailType[];
  version: number;
};

export type RoutingRuleInput = Omit<RoutingRule, "id" | "position" | "isDefault" | "version">;

export type Recipient = {
  id: string;
  name: string;
  email: string;
  status: VerificationStatus;
  ruleCount: number;
  lastDeliveryAt?: string;
  version: number;
};

export type Inbox = {
  id: string;
  label: string;
  email: string;
  status: VerificationStatus;
  useAsReplyTo: boolean;
  ruleCount: number;
  lastDeliveryAt?: string;
  version: number;
};

/**
 * Contract types plus the resident and crew emails the flow sends (confirmation, assignment, message_reply):
 * added so every email shows in the delivery log (see the report's contract notes).
 */
export type DeliveryType =
  "new_request" | "status_change" | "escalation" | "verification" | "test" | "confirmation" | "assignment" | "message_reply";
export type DeliveryStatus = "queued" | "sent" | "delivered" | "bounced" | "failed" | "skipped_unverified";

export type Delivery = {
  id: string;
  createdAt: string;
  request?: { id: string; reference: string };
  recipient: { id: string; email: string; kind: "recipient" | "inbox" | "member" };
  rule?: { id: string; name: string };
  type: DeliveryType;
  subject: string;
  status: DeliveryStatus;
  error?: string;
  providerMessageId?: string;
  /** Mock mode only: the deep link the email carries, standing in for a test inbox (test 39). */
  previewLink?: string;
};

export type DeliveryQuery = {
  status?: DeliveryStatus;
  type?: DeliveryType;
  recipientId?: string;
  requestId?: string;
  cursor?: string;
  limit?: number;
};

export type InboundReply = {
  id: string;
  receivedAt: string;
  from: string;
  request?: { id: string; reference: string };
  status: "posted" | "rejected_unknown_sender" | "rejected_expired_link" | "attachment_quarantined" | "unreadable";
  messageId?: string;
};

export type Paged<T> = { items: T[]; nextCursor: string | null; total: number };

export type TestMatchResult = {
  rule: { id: string; name: string };
  recipients: { id: string; name: string; email: string; status: VerificationStatus; willSend: boolean }[];
  inboxes: { id: string; name: string; email: string; status: VerificationStatus; willSend: boolean }[];
};

// Deep links (public)

export type MaintenanceLink = {
  kind: "request_link" | "recipient_verification";
  camp: { name: string; slug: string; logoUrl?: string; initials: string; brandColor: string };
  audience: "account" | "external";
  redirect?: { campSlug: string; requestId: string };
  request?: {
    reference: string;
    category: string;
    location: { type: "house" | "common"; houseNumber?: string; areaName?: string };
    urgency: Urgency;
    status: RequestStatus;
    description: string;
    createdAt: string;
    acknowledgedAt?: string;
    acknowledgedByYou: boolean;
  };
  signInReference?: string;
  email?: string;
  expiresAt: string;
};
