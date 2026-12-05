// Events domain shapes (docs/api-contract.md § Events). Lists and tickets never carry child names.
import type { Money } from "@/lib/format/money";

export type EventStatus =
  | "draft"
  | "committee_review"
  | "parallel_review"
  | "in_revision"
  | "approved"
  | "published"
  | "completed"
  | "financial_closeout"
  | "archived"
  | "cancelled";

export type StageKey = "committee" | "finance" | "facility";
export type StageState = "not_started" | "in_review" | "approved" | "returned" | "skipped";

export type PersonRef = { id: string; name: string };

export type StageDecision = {
  committeeId?: string;
  committeeName?: string;
  reviewer: PersonRef;
  decision: "approve" | "return";
  comment?: string;
  decidedAt: string;
};

export type Stage = {
  key: StageKey;
  state: StageState;
  skipReason?: string;
  /** Committee stage: the committee decisions still needed (host chair, co-host chairs). */
  required?: { committeeId: string; committeeName: string; chair: PersonRef }[];
  /** "Returned by Finance review" when a parallel stage was stopped by the other stage's return. */
  stoppedBy?: StageKey;
  decisions: StageDecision[];
};

export type Audience = "camp" | "residents" | "committee";
export type RegistrationStatus = "confirmed" | "waitlisted" | "cancelled";

export type EventVenue = { type: "facility" | "other"; facilityId?: string; name: string };
export type EventHost = { type: "committee" | "camp"; id?: string; name: string };

export type EventSummary = {
  id: string;
  title: string;
  status: EventStatus;
  startsAt: string;
  endsAt: string;
  venue: EventVenue;
  hostedBy: EventHost;
  official: boolean;
  capacity?: number;
  placesLeft?: number;
  registrationOpen: boolean;
  viewerRegistration?: { id: string; status: RegistrationStatus; waitlistPosition?: number };
};

export type EventBudget = {
  requested: Money;
  purpose: string;
  reserved?: Money;
  allocation?: { id: string; name: string };
  state: "none" | "reserved" | "released";
  reservedAt?: string;
  releasedAt?: string;
};

export type VolunteerRole = { id: string; name: string; places: number; filled: number; viewerSignedUp: boolean };

export type EventViewer = {
  isOwner: boolean;
  canEdit: boolean;
  /** Owner, CCH, ADM or COO in scope: the manager menu, banner and approval page. */
  canManage: boolean;
  canViewApproval: boolean;
  reviewableStages: StageKey[];
  canPublish: boolean;
  canCheckIn: boolean;
  canSeeBudget: boolean;
  registrationId?: string;
  /** The viewer submitted the current round, so they can't decide its stages (self-review). */
  submittedCurrentRound: boolean;
  /** Verified adult in the audience: volunteer sign-up and wall sharing. */
  isResident: boolean;
};

export type EventDetail = EventSummary & {
  description: string;
  audience: Audience;
  coHostCommitteeIds: string[];
  registrationRequired: boolean;
  waitlistEnabled: boolean;
  registrationClosesAt?: string;
  consentRequired: boolean;
  consentText?: string;
  consentVersion?: number;
  budget?: EventBudget;
  volunteerRoles: VolunteerRole[];
  stages: Stage[];
  round: number;
  ownerId: string;
  submittedEver: boolean;
  latestReturn?: { stage: StageKey; reviewer: PersonRef; comment: string; decidedAt: string };
  cancelReason?: string;
  closeout?: { reconciled: boolean };
  /** Managers only: confirmed and waitlisted households, for the cancel copy. */
  registeredHouseholds?: number;
  viewer: EventViewer;
  version: number;
};

export type EventInput = {
  title: string;
  description?: string;
  hostedBy?: { type: "committee" | "camp"; id?: string };
  coHostCommitteeIds?: string[];
  audience?: Audience;
  startsAt?: string;
  endsAt?: string;
  venue?: { type: "facility" | "other"; facilityId?: string; location?: string };
  registrationRequired?: boolean;
  capacity?: number;
  waitlistEnabled?: boolean;
  registrationClosesAt?: string | null;
  consentRequired?: boolean;
  consentText?: string;
  budget?: { amountMinor: number; purpose: string } | null;
  volunteerRoles?: { id?: string; name: string; places: number }[];
};

export type EventListQuery = {
  scope?: "upcoming" | "mine" | "managing";
  from?: string;
  to?: string;
  committeeId?: string;
  status?: EventStatus;
  q?: string;
  registrationOpen?: boolean;
  cursor?: string;
  limit?: number;
};

export type EventPage = {
  items: EventSummary[];
  nextCursor: string | null;
  viewer: { canCreate: boolean; showManaging: boolean };
  /** Filter options (in real mode from GET /camps/{campId}/committees). */
  committees: { id: string; name: string }[];
};

export type HostOption = {
  type: "committee" | "camp";
  id?: string;
  name: string;
  /** Full-control delegation with event.publish in this scope. */
  canPublish: boolean;
  /** Remaining delegation spending limit when publishing directly. */
  spendingLimit?: Money;
  /** Committees linked to this host that may co-host. */
  linkedCommitteeIds: string[];
};

export type Facility = { id: string; name: string; capacity: number };

export type VenueConflict = { kind: "booking" | "event" | "block"; label: string; startsAt: string; endsAt: string; confirmed: boolean };

export type Registration = {
  id: string;
  eventId: string;
  householdId: string;
  houseNumber: string;
  status: RegistrationStatus;
  waitlistPosition?: number;
  attendees: { attendeeId: string; personId: string; kind: "adult" | "child" }[];
  party: { adults: number; children: number };
  consentAcceptedAt?: string;
  version: number;
};

export type MyRegistration = {
  registration: Registration | null;
  eligibleAttendees: { adults: { personId: string; name: string }[]; childIds: string[] };
  householdId?: string;
};

export type RegistrationRow = {
  id: string;
  householdId: string;
  houseNumber: string;
  registrant: PersonRef;
  party: { adults: number; children: number };
  status: RegistrationStatus;
  waitlistPosition?: number;
  consent: "given" | "missing" | "not_required";
  checkedIn: { count: number; total: number };
  createdAt: string;
};

export type RegistrationCounts = {
  confirmedPeople: number;
  confirmedHouseholds: number;
  checkedInHouseholds: number;
  waitlistedPeople: number;
  checkedInPeople: number;
  placesLeft: number | null;
};

export type RegistrationsQuery = {
  status?: RegistrationStatus;
  q?: string;
  checkedIn?: boolean;
  consent?: "missing";
  hasChildren?: boolean;
  sort?: string;
  page?: number;
  limit?: number;
};

export type RegistrationsPage = { items: RegistrationRow[]; page: number; total: number; pageCount: number; counts: RegistrationCounts };

export type Participant = {
  attendeeId: string;
  kind: "adult" | "child";
  name: string | null;
  nameHidden: boolean;
  age?: number;
  consent: "given" | "missing" | "not_required";
  consentAt?: string;
  checkIn?: { id: string; at: string; by: PersonRef };
};

export type CheckInResult = { registration: RegistrationRow; checkedIn: { attendeeId: string; checkInId: string; at: string }[] };

export type AuditItem = { id: string; occurredAt: string; actor: PersonRef; action: string; reason?: string };

export type ApprovalRound = { round: number; submittedAt: string; submittedBy: PersonRef; stages: Stage[]; outcome?: string };

export type ApprovalView = {
  status: EventStatus;
  rounds: ApprovalRound[];
  budget?: EventBudget;
  facilityHold?: { facilityId: string; name: string; startsAt: string; endsAt: string; state: "tentative" | "booked" | "released" };
  closeout?: { reconciled: boolean; reconcileUrl?: string };
  history: AuditItem[];
  historyNextCursor: string | null;
};

export type Ticket = {
  registrationId: string;
  ticketToken: string | null;
  qrImageUrl: string | null;
  qrSvg: string | null;
  status: RegistrationStatus;
  waitlistPosition?: number;
  event: { id: string; title: string; startsAt: string; endsAt: string; venueName: string; status: EventStatus };
  houseNumber: string;
  party: { adults: number; children: number };
  checkedInAt?: string;
  updatedAt: string;
};

export type LifecycleAction = "complete" | "closeout/start" | "closeout/finish" | "archive" | "withdraw";

/** Published events in the shape other domains read (calendar, home, wall). */
export type PublishedEventRef = {
  id: string;
  campId: string;
  committeeId: string;
  committeeName: string;
  title: string;
  startsAt: string;
  endsAt: string;
  venue: string;
  capacity: number;
  going: number;
  official: boolean;
  householdIds: string[];
};
