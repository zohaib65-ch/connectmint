// Bus duty contract types (docs/api-contract.md § Bus duty; docs/screens.md BUS-01…16). Child names, grades and
// schools appear only in the shapes marked "child data". Dates are camp-local YYYY-MM-DD, times camp-zone HH:mm and
// instants UTC ISO strings. Versioned records carry `version` for If-Match.

export type Direction = "am" | "pm";
export type ShiftDirection = Direction | "other";
export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri";
export const WEEKDAYS: Weekday[] = ["mon", "tue", "wed", "thu", "fri"];

/** The household's place in the programme (nav and route gating). */
export type BusStatusKey = "participant" | "eligible_undecided" | "declined" | "private_transport" | "not_eligible";

/** Allowed or blocked, with the server's code and copy (business rule 22). */
export type ActionState = { allowed: boolean; code?: string; reason?: string };
export type PersonRef = { id: string; name: string };
export type HouseRef = { id: string; houseNumber: string };

/** GET …/bus/me (proposed): who the caller is in the programme. Drives BusGate and the module tabs. */
export type BusContext = {
  busStatus: BusStatusKey;
  guardian: boolean;
  /** Opted in for duty, named as a volunteer or holding a shift this term. */
  dutyEligible: boolean;
  coordinator: boolean;
  /** Full coordinator or admin: terms, rules, routes and release settings. The assistant has this false. */
  termManager: boolean;
  personnelBusIds: string[];
  /** Buses the caller follows: children's buses, plus every bus for volunteers, personnel and coordinators. */
  busIds: string[];
  buses: { id: string; name: string; routeName: string }[];
  term?: { id: string; name: string; status: TermStatus; startDate: string; endDate: string };
  /** The camp has the Premium `ai` feature (Bus Duty Assistant). */
  aiAvailable: boolean;
};

// ---- Terms ---------------------------------------------------------------------------------------------------

export type TermStatus = "draft" | "published" | "closed";
export type AfterCutoffPolicy = "block" | "late_notice";
export type Cutoff = { dayOffset: -1 | 0; time: string };

export type Term = {
  id: string;
  name: string;
  status: TermStatus;
  startDate: string;
  endDate: string;
  window: { opensOn: string; closesOn: string; closesAt: string };
  lateUntil?: string;
  grades: string[];
  schools: string[];
  amCutoff: Cutoff;
  pmCutoff: Cutoff;
  afterCutoffPolicy: AfterCutoffPolicy;
  timeZone: string;
  version: number;
};

export type TermInput = Omit<Term, "id" | "status" | "version">;

export type TermPlanning = {
  grades: { grade: string; children: number }[];
  demandByDay: { weekday: Weekday; am: number; pm: number }[];
  routeCapacity: { routeName: string; seats: number }[];
  busesNeeded: number;
  busesAssigned: number;
  quotas: { requiredShifts: number; tiers: { label: string; shifts: number }[] };
  exemptions: number;
  readiness: { key: "routes" | "buses" | "rules" | "release"; label: string; done: boolean }[];
};

// ---- Parent dashboard and rides (BUS-01) ----------------------------------------------------------------------

export type EnrollmentStatus = "none" | "enrolled" | "pending_assignment" | "late_pending" | "declined";
export type DutyChoiceStatus = "opted_in" | "exemption_approved" | "exemption_pending" | "reduced_quota" | "none";

export type LiveStatusType = "heading_home" | "five_minutes" | "delay" | "departed" | "arrived" | "route_change" | "cancelled" | "emergency";

export type LiveStatus = {
  id: string;
  busId: string;
  date: string;
  direction: Direction;
  type: LiveStatusType;
  message: string;
  delayMinutes?: number;
  routeChange?: string;
  actor: PersonRef;
  postedAt: string;
  corrected?: { at: string; by: string; original: string };
  retracted?: { at: string; by: string; reason: string };
  /** Only for the caller's stop, only when the route has ETA on and the volunteer consented (rule 43). */
  eta?: { stopTime: string; /** Whole minutes until the bus reaches the caller's stop (from shared location). */ minutesAway: number };
  version: number;
};

export type BusDashboard = {
  term: { id: string; name: string; startDate: string; endDate: string; afterCutoffPolicy: AfterCutoffPolicy };
  enrollment: {
    status: EnrollmentStatus;
    /** Child data: first names and the bus per child. */
    children: { id: string; firstName: string; busName?: string; routeName?: string }[];
    amStop?: string;
    pmStop?: string;
    duty: DutyChoiceStatus;
  };
  today: { busId: string; busName: string; routeName: string; directions: Direction[]; current?: LiveStatus }[];
  /** Guardians change rides; other adults in the household read them. */
  canChangeRides: boolean;
  /** Duty card hidden for a full exemption with no claimed shifts. */
  showDuty: boolean;
};

/** Child data. */
export type Ride = {
  id: string;
  child: { id: string; firstName: string };
  date: string;
  direction: Direction;
  busId?: string;
  busName?: string;
  stop: { id: string; name: string; time: string };
  status: "riding" | "not_riding";
  late: boolean;
  reasonCode?: string;
  reasonLabel?: string;
  cutoffAt: string;
  afterCutoffPolicy: AfterCutoffPolicy;
  blockedDate?: { reason: string };
  version: number;
};

export type RidesPage = { items: Ride[]; nextFrom?: string; reasons: ReasonOption[] };
export type ReasonOption = { id: string; label: string; needsNote: boolean };
export type RideHistoryEntry = { id: string; status: "riding" | "not_riding"; reasonLabel?: string; note?: string; late: boolean; actor: string; at: string };
export type AttendanceInput = { status: "riding" | "not_riding"; reasonCode?: string; note?: string; clientRecordedAt: string };

// ---- Enrollment (BUS-02, BUS-03) ------------------------------------------------------------------------------

export type WindowState = "open" | "late" | "closed" | "unpublished";

export type EnrollmentOptions = {
  term: { id: string; name: string; startDate: string; endDate: string };
  window: { opensOn: string; closesOn: string; closesAt: string; lateUntil?: string; state: WindowState };
  /** Child data: eligible children only. */
  children: { id: string; firstName: string; schoolId?: string; grade?: string }[];
  schools: { id: string; name: string }[];
  grades: string[];
  stops: { id: string; name: string; routeName: string; amTime?: string; pmTime?: string }[];
  reasonCodes: { id: string; name: string }[];
  adults: PersonRef[];
  /** Shifts required for 1, 2 and 3+ enrolled children. */
  quotaPreview: { children: number; shifts: number }[];
  termsSlug: string;
  busStatus: BusStatusKey;
  guardian: boolean;
};

export type EnrollmentChild = {
  childId: string;
  firstName: string;
  included: boolean;
  schoolId: string;
  grade: string;
  am: Weekday[];
  pm: Weekday[];
  amStopId?: string;
  pmStopId?: string;
};

export type DateException = { childId: string; date: string; direction: "am" | "pm" | "both"; ride: "not_riding" | "riding" };
export type EmergencyContact = { name: string; relationship: string; phone: string };
export type DutyChoice = { choice: "opt_in"; volunteerIds: string[] } | { choice: "exemption"; reasonCodeId: string; note?: string; documentUploadIds: string[] };

export type EnrollmentDraft = {
  children: EnrollmentChild[];
  exceptions: DateException[];
  contacts: EmergencyContact[];
  duty?: DutyChoice;
};

/** Child data. */
export type Enrollment = EnrollmentDraft & {
  status: EnrollmentStatus | "draft";
  submittedAt?: string;
  version: number;
  updatedBy?: string;
};

export type ChangeRequestType = "rides" | "stop" | "add_child" | "remove_child" | "bus" | "leave";
export type ChangeRequest = {
  id: string;
  type: ChangeRequestType;
  childId?: string;
  /** Child data (own household only). */
  childName?: string;
  summary: string;
  effectiveDate: string;
  reason: string;
  status: "pending" | "approved" | "denied" | "withdrawn";
  decisionReason?: string;
  submittedAt: string;
  submittedBy: string;
};

export type ChangeRequestInput = {
  type: ChangeRequestType;
  childId?: string;
  details: { am?: Weekday[]; pm?: Weekday[]; amStopId?: string; pmStopId?: string; busId?: string; schoolId?: string; grade?: string };
  effectiveDate: string;
  reason: string;
};

// ---- Duty (BUS-04, BUS-05) ------------------------------------------------------------------------------------

export type ShiftStatus = "open" | "full" | "cancelled" | "blocked";

export type Shift = {
  id: string;
  termId: string;
  busId: string;
  busName: string;
  routeName: string;
  date: string;
  direction: ShiftDirection;
  templateName: string;
  start: string;
  end: string;
  timeZone: string;
  staffing: { required: number; filled: number };
  volunteers: { userId: string; name: string; assignmentId: string }[];
  status: ShiftStatus;
  blockedReason?: string;
  swapPending: boolean;
  mine: boolean;
  /** Present only for duty-eligible callers (claim) or assigned volunteers (release, swap). */
  myActions: { claim?: ActionState; release?: ActionState; swap?: ActionState };
  version: number;
};

export type ReleaseMode = "fcfs" | "all_at_once" | "staggered" | "assigned" | "coordinator";

export type DutySummary = {
  required: number;
  claimed: number;
  completed: number;
  credits: { verified: number; pending: number };
  adjustments: { label: string; until?: string }[];
  release: { mode: ReleaseMode; state: "open" | "not_open" | "closed" | "assigned" | "coordinator"; opensAt?: string; closesAt?: string; tier?: string; toConfirm?: number };
  nextShift?: Shift;
  incomingSwaps: number;
  exempt: boolean;
};

export type SwapState = "awaiting_replacement" | "awaiting_coordinator" | "approved" | "declined" | "denied" | "cancelled";
export type Swap = {
  id: string;
  shiftId: string;
  shiftLabel: string;
  requester: PersonRef;
  replacement: PersonRef;
  exchangeShiftLabel?: string;
  note?: string;
  state: SwapState;
  createdAt: string;
  direction: "incoming" | "outgoing";
  version: number;
};

export type SwapCandidate = { userId: string; name: string; houseNumber?: string; eligible: boolean; reason?: string; shifts: { id: string; label: string }[] };

export type ShiftIssue = { id: string; category: string; urgency: "normal" | "urgent"; description: string; reporter: string; at: string; status: "open" | "resolved" };
export type ShiftAudit = { id: string; actor: string; action: string; at: string; reason?: string };

export type ShiftDetail = Shift & {
  /** Shift-level status for the badge. */
  runState: "assigned" | "checked_in" | "completed" | "missed" | "released" | "swap_pending" | "open";
  checkIns: { userId: string; name: string; at: string }[];
  completedAt?: string;
  credit: { status: "none" | "pending" | "verified" | "declined"; reason?: string; by?: string };
  issues: ShiftIssue[];
  history: ShiftAudit[];
  manifest: { busId: string; date: string; direction: Direction; closed: boolean; boardedNotDropped: number } | null;
  firstStop?: string;
  swapWith?: string;
  canCheckIn: ActionState;
  canComplete: ActionState;
  canVerify: boolean;
  canReassign: boolean;
  isAssigned: boolean;
};

export type IssueInput = { category: string; urgency: "normal" | "urgent"; description: string; photoUploadIds: string[] };

// ---- Manifest (BUS-06) ----------------------------------------------------------------------------------------

export type ManifestStatus = "expected" | "not_riding" | "boarded" | "absent" | "dropped_off";

/** Child data. */
export type ManifestEntry = {
  id: string;
  childLabel: string;
  grade: string;
  stopId: string;
  status: ManifestStatus;
  notRidingReason?: string;
  statusAt?: string;
  statusBy?: string;
  version: number;
};

export type DiscrepancyType = "not_riding_boarded" | "unlisted_rider" | "departed_expected" | "closed_boarded" | "headcount_mismatch";
export type Discrepancy = {
  id: string;
  type: DiscrepancyType;
  busId: string;
  busName: string;
  date: string;
  direction: Direction;
  note: string;
  reporter: string;
  at: string;
  status: "open" | "resolved";
  resolution?: { note: string; by: string; at: string };
};

export type RosterChanges = { from: number; to: number; at: string; added: string[]; removed: string[]; changed: string[]; summary: string };

export type Manifest = {
  bus: { id: string; name: string };
  route: { id: string; name: string };
  vehicle: string;
  capacity: number;
  date: string;
  direction: Direction;
  rosterVersion: number;
  generatedAt: string;
  cancelled?: { at: string; by: string; reason: string };
  volunteers: { id: string; name: string; checkedIn: boolean }[];
  counts: Record<ManifestStatus, number> & { total: number };
  stops: { id: string; name: string; time: string; entries: ManifestEntry[] }[];
  discrepancies: Discrepancy[];
  closedAt?: string;
  /** Latest roster change, for the banner. */
  lastChange?: RosterChanges;
  departed: boolean;
};

export type ManifestStatusInput = { status: ManifestStatus; rosterVersion: number; override?: boolean; correction?: boolean; reason?: string };
export type ManifestStatusResult = { entry: ManifestEntry; counts: Manifest["counts"]; discrepancy?: Discrepancy };

// ---- Live status (BUS-07) -------------------------------------------------------------------------------------

export type StatusTemplate = { id: string; type: LiveStatusType; message: string };

export type LiveBoard = {
  bus: { id: string; name: string; routeName: string; etaEnabled: boolean };
  date: string;
  direction: Direction;
  runs: { direction: Direction; exists: boolean }[];
  current?: LiveStatus;
  items: LiveStatus[];
  /** Assigned volunteer of this run, authorised personnel, coordinator or admin. */
  canPost: boolean;
  allowedTypes: LiveStatusType[];
  /** Coordinators correct and retract any post; posters their own. */
  moderator: boolean;
  myId: string;
  etaConsent: boolean;
  etaSharing: boolean;
  templates: StatusTemplate[];
};

export type LiveStatusInput = { date: string; direction: Direction; type: LiveStatusType; message: string; delayMinutes?: number; routeChange?: string; templateId?: string; confirmDuplicate?: boolean };

// ---- Channel (BUS-08) -----------------------------------------------------------------------------------------

export type ChannelPost = {
  id: string;
  kind: "roster_change" | "announcement";
  version?: number;
  busName: string;
  routeName: string;
  summary?: string;
  body?: string;
  urgent: boolean;
  author?: PersonRef;
  attachments: { id: string; name: string; url: string; contentType: string }[];
  createdAt: string;
  canDelete: boolean;
};

export type BusChannel = { bus: { id: string; name: string; routeName: string }; items: ChannelPost[]; canPost: boolean; canOpenManifest: boolean };

// ---- Coordinator (BUS-09…16) ----------------------------------------------------------------------------------

export type CountRow = { label: string; children: number; households: number };

export type CoordinatorDashboard = {
  term?: { id: string; name: string; status: TermStatus };
  terms: { id: string; name: string; status: TermStatus }[];
  stats: { children: number; households: number; volunteersAvailable: number; pendingApprovals: number; openDiscrepancies: number; understaffed: number };
  today: { busId: string; busName: string; direction: Direction; status?: LiveStatusType; boarded: number; expected: number; staffing: { required: number; filled: number }; shiftId?: string }[];
  discrepancies: Discrepancy[];
  totals: { bySchool: CountRow[]; byGrade: CountRow[]; byRoute: CountRow[]; byWeekday: CountRow[]; byDirection: CountRow[]; byHousehold: { label: string; children: number }[] };
  demand: { busId: string; busName: string; weekday: Weekday; direction: Direction; riders: number; capacity: number }[];
  occupancy: { busName: string; capacity: number; peak: number; average: number }[];
  gaps: { label: string; detail: string; kind: "capacity" | "staffing" }[];
  busRequirements: string[];
  grades: string[];
  volunteerAvailability: { label: string; available: number; needed: number }[];
};

export type RuleTierCondition = "children_1" | "children_2" | "children_3plus" | "rides_5" | "rides_10";
export type Rules = {
  requiredShifts: number;
  tiers: { condition: RuleTierCondition; shifts: number }[];
  reducedAmount: number;
  additionalAmount: number;
  credits: { am: number; pm: number; other: number };
  minStaffing: number;
  replacementDeadlineHours: 12 | 24 | 48 | 72;
  reminders: ("1h" | "24h" | "48h")[];
  notRidingReasons: string[];
  hardshipAllowance: number;
  claimLimitPerWindow: number;
  eligibleVolunteersPerHousehold: number;
  householdParticipation: "every_household" | "opted_in_only";
  version: number;
};
export type RulesPreview = { householdsChanged: number; overClaimed: number; details: string[] };

export type ExemptionType = "full" | "reduced" | "additional" | "hardship" | "early_window";
export type Exemption = {
  id: string;
  household: HouseRef;
  type: ExemptionType;
  amount?: number;
  reasonCode: { id: string; name: string };
  grantedBy: string;
  grantedAt: string;
  expiresOn: string;
  status: "active" | "expired" | "revoked";
  note?: string;
  revokeReason?: string;
  version: number;
};
export type ExemptionInput = { householdId: string; type: ExemptionType; amount?: number; reasonCodeId: string; expiresOn: string; note?: string };

export type ReasonCode = { id: string; name: string; appliesTo: ("exemption" | "hardship" | "decision")[]; validityDays: number; active: boolean; version: number };
export type BusAudit = { id: string; actor: string; action: string; at: string; reason?: string; subject: "rules" | "exemptions" | "assignments" };

export type Stop = { id: string; name: string; amTime?: string; pmTime?: string; landmark?: string; riders: number };
export type Route = { id: string; name: string; etaEnabled: boolean; stops: Stop[]; usedBy: string[]; version: number };
export type Vehicle = { id: string; name: string; plate?: string; seats: number; accessible: boolean; active: boolean; version: number };
export type TermBus = { id: string; name: string; routeId: string; routeName: string; vehicleId: string; vehicleName: string; capacity: number; youngestAge?: number; adultsRequired: number; version: number };
/** Age-based supervision: riders under `underAge` need `adults` volunteers on board. */
export type SupervisionRule = { id: string; underAge: number; adults: number };

export type Proposal = {
  version: number;
  createdAt: string;
  totalRiders: number;
  buses: { busId: string; busName: string; capacity: number; cells: { weekday: Weekday; direction: Direction; riders: number }[] }[];
  /** Child data for the coordinator. */
  unplaced: { enrollmentChildId: string; childLabel: string; grade: string; reason: string }[];
  placements: { enrollmentChildId: string; childLabel: string; busId: string }[];
};

export type ReleaseWindow = { id: string; opensAt: string; closesAt: string; group: "all" | "tier_1" | "tier_2" | "early" | "below_quota"; maxClaims?: number; state: "upcoming" | "open" | "closed" };
export type ReleaseSettings = {
  mode: ReleaseMode;
  windows: ReleaseWindow[];
  conflictRules: { blockOverlap: true; blockTwoBuses: boolean; blockBlackouts: true; maxPerWeek?: number; minHoursBetween: number };
  version: number;
};
export type ReleasePreview = { windows: { opensAt: string; closesAt: string; group: string; eligibleHouseholds: number }[] };

export type ShiftTemplate = { id: string; name: string; direction: ShiftDirection; start: string; end: string; timeZone: string; staffing: number; version: number };
export type Blackout = { id: string; date: string; reason: string; claimedShifts: number };
export type RosterPreviewInput = {
  templateIds: string[];
  weekdays: Weekday[];
  range: { from: string; to: string };
  skipHolidays: boolean;
  fairRotation: boolean;
  strategy: "rotate" | "balance_quota";
  staffingOverrides: { busId: string; staffing: number }[];
};
export type RosterPreview = {
  previewId: string;
  shifts: number;
  slots: number;
  gaps: { label: string }[];
  fairness: { min: number; median: number; max: number; mostRepeated: string };
  conflicts: { label: string; href?: string }[];
  manifestsChanged: number;
};
export type RosterVersion = { version: number; at: string; actor: string; summary: string };
export type RosterSuggestion = { id: string; kind: "fill_gap" | "rebalance" | "holiday"; title: string; detail: string; shiftId?: string; userId?: string };

export type ApprovalType = "join" | "leave" | "late_enrollment" | "change" | "swap" | "release" | "exception" | "roster_adjustment";
export type Approval = {
  id: string;
  type: ApprovalType;
  requester: PersonRef & { houseNumber?: string };
  summary: string;
  submittedAt: string;
  state: "pending" | "awaiting_replacement" | "approved" | "denied";
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
  version: number;
};
export type ApprovalDetail = Approval & {
  before: { label: string; value: string }[];
  after: { label: string; value: string }[];
  impact: string[];
  /** Approve disabled with this reason (swap not accepted, replacement ineligible, capacity). */
  blocked?: { code: string; reason: string };
  documents: { id: string; name: string; url: string }[];
  history: { id: string; actor: string; action: string; at: string }[];
};

export type NoticeAudience = {
  allBuses: boolean;
  busIds: string[];
  routeIds: string[];
  stopIds: string[];
  schools: string[];
  grades: string[];
  weekdays: Weekday[];
  directions: Direction[];
  date?: string;
  includeVolunteers: boolean;
  volunteersOnly: boolean;
};
export type NoticeInput = { audience: NoticeAudience; title: string; body: string; urgency: "normal" | "urgent"; push: boolean; email: boolean; postToChannels: boolean };
export type BusNotice = { id: string; title: string; audienceSummary: string; sentAt: string; sender: string; urgency: "normal" | "urgent"; delivered: { households: number; volunteers: number; push: number; email: number } };
export type NoticeOptions = { buses: { id: string; name: string }[]; routes: { id: string; name: string }[]; stops: { id: string; name: string }[]; schools: string[]; grades: string[] };

/** Camp-level bus programme settings (BUS-10). `locationEta` off means manual statuses only, whatever the routes say. */
export type BusProgramSettings = { locationEta: boolean; version: number };
