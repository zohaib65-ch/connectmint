// Connect Marketplace and integration grants (M4 Batch 5; docs/api-contract.md § Connect Marketplace). One marketplace
// for all three suites: a business registers its profile once (the Batch 4 directory listing plus categories,
// visibility and photos) and chooses where it appears. Camps and households see only what a request or an
// integration grant allows; a business never sees camp member lists, unrelated household data or child records.

import type { Money } from "../../types";

export type Suite = "campconnect" | "homeconnect" | "businessconnect";
/** Who is asking: a camp, a household, a business or CollabMint platform staff. */
export type ConnectSide = { suite: Suite | "platform"; tenantId: string };

export type ListingVisibility = "campconnect" | "homeconnect";
export type ModerationStatus = "approved" | "pending" | "hidden";
export type VerificationStatus = "none" | "requested" | "verified";
export type ProviderKind = "company" | "agency" | "sole_trader";

export type Review = { id: string; author: string; rating: 1 | 2 | 3 | 4 | 5; text: string; at: string; suite: ListingVisibility };

/** A marketplace provider: the Batch 4 directory listing plus marketplace fields. */
export type Provider = {
  id: string;
  slug: string;
  name: string;
  industry: string;
  summary: string;
  categories: string[];
  services: string[];
  areas: string[];
  city: string;
  kind: ProviderKind;
  verified: boolean;
  rating: { average: number; count: number };
  /** In-app requests need the provider to run on CollabMint; others are contact-only. */
  onCollabMint: boolean;
  photos: string[];
  email?: string;
  phone?: string;
  website?: string;
};

export type ProviderDetail = Provider & {
  reviews: Review[];
  myRequests: RequestSummary[];
  /** Whether the viewer can send an in-app request (and why not). */
  canRequest: { ok: true } | { ok: false; reason: string };
  reported: boolean;
};

export type MarketplaceResults = { providers: Provider[]; categories: string[]; areas: string[]; total: number };

// ---- Requests: contact → quote → booking → work → invoice → review -------------------------------------------------

export type RequestKind = "event_vendor" | "resident" | "household";
export type RequestStatus = "requested" | "quoted" | "booked" | "in_progress" | "completed" | "verified" | "invoiced" | "paid" | "declined" | "cancelled";
export type RequestAction =
  | "submit_quote"
  | "decline"
  | "cancel"
  | "approve_quote"
  | "decline_quote"
  | "assign"
  | "start"
  | "post_update"
  | "complete"
  | "verify"
  | "send_invoice"
  | "record_payment"
  | "close_budget"
  | "review";
export type RequestRole = "requester" | "provider";

export type RequestSummary = {
  id: string;
  number: string;
  kind: RequestKind;
  title: string;
  status: RequestStatus;
  provider: { id: string; slug: string; name: string };
  requester: { tenant: string; name: string; suite: Suite };
  preferredDate: string;
  amount?: Money;
  updatedAt: string;
  /** Data exchange for this request has stopped (grant revoked or expired). */
  exchangeStopped: boolean;
};

export type RequestUpdate = { id: string; at: string; by: string; text: string; shared: boolean };

export type ServiceRequest = RequestSummary & {
  category: string;
  details: string;
  /** The agreed scope: what the provider may see and do (agencies see only this). */
  scope: string[];
  recurring: "weekly" | "fortnightly" | "monthly" | null;
  address?: string;
  event?: { title: string; date: string; budget: Money; committed: Money; closed: boolean };
  quote?: { amount: Money; note: string; validUntil: string; at: string };
  booking?: { date: string; start: string; end: string; staff: string[]; resources: string[]; visits: string[] };
  updates: RequestUpdate[];
  invoice?: { number: string; amount: Money; issuedOn: string; status: "sent" | "paid"; paidOn?: string; method?: string };
  review?: Review;
  grant: { id: string; status: GrantStatus; scopes: GrantScope[] } | null;
  /** The viewer's side of this request. */
  role: RequestRole;
  /** Data-driven: what the viewer may do next, and why something is blocked. */
  next: { action: RequestAction; blockedBy?: string }[];
  /** Spending limit for the approver (event vendor requests approved by a committee coordinator). */
  approvalLimit?: Money;
  history: { at: string; actor: string; action: string }[];
  version: number;
};

export type RequestInput = {
  providerSlug: string;
  kind: RequestKind;
  title: string;
  category: string;
  details: string;
  scope: string[];
  preferredDate: string;
  recurring: "weekly" | "fortnightly" | "monthly" | null;
  address?: string;
  event?: { title: string; date: string; budgetMinor: number };
  /** Consent to the listed scopes: required, or nothing is sent. */
  consent: boolean;
};

export type StepInput = {
  amountMinor?: number;
  note?: string;
  validDays?: number;
  date?: string;
  start?: string;
  end?: string;
  staffIds?: string[];
  resourceIds?: string[];
  text?: string;
  shared?: boolean;
  rating?: number;
  method?: string;
};

/** What the provider can assign (provider side only). */
export type AssignOptions = { staff: { id: string; name: string; title: string }[]; resources: { id: string; name: string }[] };

// ---- Integration grants ----------------------------------------------------------------------------------------------

export type GrantScope =
  | "event_details"
  | "contact_name"
  | "service_request"
  | "service_address"
  | "status_updates"
  | "schedule_updates"
  | "invoices"
  | "route_stops"
  | "rider_counts"
  | "pickup_times"
  | "driver_vehicle"
  | "staff_schedule_times"
  | "staff_names"
  | "staff_leave";
export type GrantStatus = "active" | "revoked" | "expired";
export type GrantParty = { suite: Suite; tenantId: string; name: string };

export type Grant = {
  id: string;
  purpose: string;
  source: GrantParty;
  destination: GrantParty;
  scopes: GrantScope[];
  authorisedBy: string;
  authorisedOn: string;
  expiresOn?: string;
  status: GrantStatus;
  revoked?: { on: string; by: string; reason?: string };
  requestIds: string[];
  /** Managed on another screen (the M3 shared calendar). */
  manageHref?: string;
  canRevoke: boolean;
  version: number;
};
export type GrantEvent = { id: string; grantId: string; at: string; actor: string; action: string };
export type GrantsView = { grants: Grant[]; events: GrantEvent[] };

// ---- Moderation, provider profile, transport ----------------------------------------------------------------------------

export type ModerationItem = {
  providerId: string;
  providerSlug: string;
  providerName: string;
  audience: string;
  audienceLabel: string;
  status: ModerationStatus;
  verification: VerificationStatus;
  reports: { id: string; reason: string; by: string; at: string }[];
  submittedOn: string;
  version: number;
};
export type ModerationView = { items: ModerationItem[]; scope: "camp" | "platform" };
export type ModerationAction = "approve" | "hide" | "dismiss_reports" | "verify" | "reject_verification";

export type MarketProfile = {
  businessId: string;
  slug: string;
  listed: boolean;
  categories: string[];
  visibility: ListingVisibility[];
  photos: string[];
  kind: ProviderKind;
  verification: VerificationStatus;
  moderation: { audience: string; status: ModerationStatus; reports: number }[];
  rating: { average: number; count: number };
  reviews: Review[];
  allCategories: string[];
  version: number;
};
export type MarketProfileInput = { categories: string[]; visibility: ListingVisibility[]; photos: string[]; kind: ProviderKind };

export type TransportStop = { name: string; time: string; riders: number };
export type TransportLink = {
  id: string;
  camp: { id: string; name: string };
  provider: { id: string; name: string; slug: string };
  route: { id: string; name: string; days: string; am: string; pm: string };
  /** Minimum the provider needs: stops, pickup times and how many riders board. Never names, ages or guardians. */
  stops: TransportStop[];
  driver?: { id: string; name: string };
  vehicle?: { id: string; name: string; plate: string };
  invoices: { number: string; period: string; amount: Money; status: "sent" | "paid" }[];
  grant: { id: string; status: GrantStatus };
  version: number;
};
export type Vehicle = { id: string; name: string; plate: string; seats: number; lastService: string; nextService: string; status: "ok" | "due" | "off_road"; log: { at: string; kind: string; note: string; by: string }[]; version: number };
export type TransportView = {
  role: "camp" | "provider";
  links: TransportLink[];
  /** Provider side only. */
  vehicles: Vehicle[];
  drivers: { id: string; name: string; onShiftToday: boolean }[];
  /** Camp side only: transport providers they could link, and bus routes not linked yet. */
  providers: { id: string; name: string; slug: string }[];
  routes: { id: string; name: string }[];
  canManage: boolean;
};
