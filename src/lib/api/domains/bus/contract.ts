// Bus duty contract (docs/api-contract.md § Bus duty). Every method is camp-scoped and returns 423 plan_locked
// without the `bus` feature, 403 bus_not_participant for hidden households and 404 for another camp's ids.
// `key` is the Idempotency-Key; `ifMatch` is the record's version.
import type { Session } from "../../contract";
import type {
  Approval,
  ApprovalDetail,
  ApprovalType,
  AttendanceInput,
  Blackout,
  BusAudit,
  BusChannel,
  BusContext,
  BusDashboard,
  BusNotice,
  ChangeRequest,
  ChangeRequestInput,
  ChannelPost,
  CoordinatorDashboard,
  Direction,
  Discrepancy,
  DiscrepancyType,
  DutySummary,
  Enrollment,
  EnrollmentDraft,
  EnrollmentOptions,
  Exemption,
  ExemptionInput,
  IssueInput,
  LiveBoard,
  LiveStatus,
  LiveStatusInput,
  LiveStatusType,
  Manifest,
  ManifestStatusInput,
  ManifestStatusResult,
  NoticeAudience,
  NoticeInput,
  NoticeOptions,
  Proposal,
  ReasonCode,
  ReleasePreview,
  ReleaseSettings,
  Ride,
  RideHistoryEntry,
  RidesPage,
  RosterPreview,
  RosterPreviewInput,
  RosterSuggestion,
  RosterVersion,
  Route,
  Rules,
  RulesPreview,
  Shift,
  ShiftDetail,
  ShiftTemplate,
  StatusTemplate,
  Stop,
  SupervisionRule,
  Swap,
  SwapCandidate,
  Term,
  TermBus,
  TermInput,
  TermPlanning,
  Vehicle, BusProgramSettings } from "./types";

export interface BusApi {
  // GET …/bus/me (proposed; see api-contract.md "Bus duty mock notes")
  busContext(session: Session, campId: string): Promise<BusContext>;

  // ---- Parent (BUS-01) ----
  busDashboard(session: Session, campId: string): Promise<BusDashboard>;
  // GET …/bus/rides?from&days (≤20)
  busRides(session: Session, campId: string, query: { from?: string; days?: number }): Promise<RidesPage>;
  // PUT …/bus/rides/{rideId}/attendance + Idempotency-Key (409 cutoff_passed, blocked_date)
  setAttendance(session: Session, campId: string, rideId: string, input: AttendanceInput, key: string): Promise<Ride>;
  rideHistory(session: Session, campId: string, rideId: string): Promise<{ items: RideHistoryEntry[] }>;

  // ---- Enrollment (BUS-02, BUS-03) ----
  enrollmentOptions(session: Session, campId: string): Promise<EnrollmentOptions>;
  enrollment(session: Session, campId: string): Promise<Enrollment>;
  // PUT …/bus/enrollment/draft + If-Match (412)
  saveEnrollmentDraft(session: Session, campId: string, draft: EnrollmentDraft, ifMatch?: string): Promise<Enrollment>;
  // POST …/bus/enrollment/submit (409 window_closed, late_enrollment_closed, capacity_reached, term_not_published)
  submitEnrollment(session: Session, campId: string, input: { draftVersion: number; acceptTerms: true }, key: string): Promise<{ status: "enrolled" | "late_pending"; enrollmentId: string; capacityReached?: boolean }>;
  declineBus(session: Session, campId: string, input: { reason: "private_transport" | "not_needed" | "other"; note?: string }): Promise<{ busStatus: string }>;
  changeRequests(session: Session, campId: string, status: "open" | "all"): Promise<{ items: ChangeRequest[] }>;
  createChangeRequest(session: Session, campId: string, input: ChangeRequestInput, key: string): Promise<ChangeRequest>;
  withdrawChangeRequest(session: Session, campId: string, requestId: string): Promise<void>;

  // ---- Duty (BUS-04, BUS-05) ----
  // GET …/bus/duty?from&to&busId&direction&open&mine
  duty(session: Session, campId: string, query: { from: string; to: string; busId?: string; direction?: string; open?: boolean; mine?: boolean }): Promise<{ items: Shift[] }>;
  dutySummary(session: Session, campId: string): Promise<DutySummary>;
  shift(session: Session, campId: string, shiftId: string): Promise<ShiftDetail>;
  claimShift(session: Session, campId: string, shiftId: string, shiftVersion: number, key: string): Promise<Shift>;
  releaseShift(session: Session, campId: string, shiftId: string, reason: string | undefined, key: string): Promise<Shift>;
  swapCandidates(session: Session, campId: string, shiftId: string): Promise<{ items: SwapCandidate[] }>;
  requestSwap(session: Session, campId: string, shiftId: string, input: { replacementUserId: string; exchangeShiftId?: string; note?: string }, key: string): Promise<Swap>;
  swaps(session: Session, campId: string): Promise<{ items: Swap[] }>;
  respondSwap(session: Session, campId: string, swapId: string, action: "accept" | "decline" | "cancel", reason: string | undefined, key: string): Promise<Swap>;
  checkIn(session: Session, campId: string, shiftId: string, key: string): Promise<Shift>;
  completeShift(session: Session, campId: string, shiftId: string, key: string): Promise<Shift>;
  reportIssue(session: Session, campId: string, shiftId: string, input: IssueInput): Promise<{ id: string }>;
  decideCredit(session: Session, campId: string, shiftId: string, input: { decision: "verify" | "decline"; reason?: string }, ifMatch: string): Promise<Shift>;
  // POST …/bus/shifts/{shiftId}/assignments (409 claim codes; override for quota_cap only)
  assignVolunteer(session: Session, campId: string, shiftId: string, input: { userId: string; reason?: string; override?: boolean }, key: string): Promise<Shift>;
  // DELETE …/bus/shifts/{shiftId}/assignments/{assignmentId} (409 below_minimum, repeat with confirm)
  removeAssignment(session: Session, campId: string, shiftId: string, assignmentId: string, input: { reason: string; confirm?: boolean }): Promise<Shift>;

  // ---- Manifest (BUS-06) ----
  manifest(session: Session, campId: string, busId: string, date: string, direction: Direction): Promise<Manifest>;
  setManifestStatus(session: Session, campId: string, busId: string, date: string, direction: Direction, entryId: string, input: ManifestStatusInput, key: string): Promise<ManifestStatusResult>;
  manifestEntryHistory(session: Session, campId: string, busId: string, date: string, direction: Direction, entryId: string): Promise<{ items: { id: string; actor: string; action: string; at: string; reason?: string }[] }>;
  emergencyContact(session: Session, campId: string, busId: string, date: string, direction: Direction, entryId: string): Promise<{ contacts: { name: string; relationship: string; phone: string }[] }>;
  reportDiscrepancy(session: Session, campId: string, busId: string, date: string, direction: Direction, input: { type: Extract<DiscrepancyType, "unlisted_rider" | "headcount_mismatch">; stopId?: string; note: string; headcount?: number }, key: string): Promise<Discrepancy>;
  closeManifest(session: Session, campId: string, busId: string, date: string, direction: Direction, rosterVersion: number): Promise<{ closedAt: string; discrepancies: Discrepancy[] }>;
  resolveDiscrepancy(session: Session, campId: string, discrepancyId: string, note: string): Promise<Discrepancy>;

  // ---- Live status (BUS-07) ----
  liveBoard(session: Session, campId: string, busId: string, query: { date?: string; direction?: Direction }): Promise<LiveBoard>;
  // POST …/bus/buses/{busId}/status (409 duplicate_status with `current`; 403 not_assigned, type_not_allowed)
  postLiveStatus(session: Session, campId: string, busId: string, input: LiveStatusInput, key: string): Promise<LiveStatus>;
  correctLiveStatus(session: Session, campId: string, busId: string, statusId: string, input: { message: string; delayMinutes?: number }, ifMatch: string): Promise<LiveStatus>;
  retractLiveStatus(session: Session, campId: string, busId: string, statusId: string, reason: string): Promise<LiveStatus>;
  // PUT …/me/consents/bus_eta (proposed cross-cutting consent endpoint)
  setEtaConsent(session: Session, campId: string, granted: boolean): Promise<{ granted: boolean }>;
  /** Camp-level programme settings (BUS-10): location-based ETA on or off for the whole camp. */
  busProgramSettings(session: Session, campId: string): Promise<BusProgramSettings>;
  saveBusProgramSettings(session: Session, campId: string, input: { locationEta: boolean }, version: number): Promise<BusProgramSettings>;
  setEtaSharing(session: Session, campId: string, busId: string, input: { date: string; direction: Direction; active: boolean }): Promise<{ active: boolean }>;
  sendEtaSample(session: Session, campId: string, busId: string, sample: { lat: number; lng: number; accuracy: number; recordedAt: string }): Promise<void>;

  // ---- Channel (BUS-08) ----
  busChannel(session: Session, campId: string, busId: string): Promise<BusChannel>;
  postChannel(session: Session, campId: string, busId: string, input: { body: string; urgent: boolean; attachmentUploadIds: string[] }, key: string): Promise<ChannelPost>;
  deleteChannelPost(session: Session, campId: string, busId: string, postId: string): Promise<void>;

  // ---- Coordinator dashboard (BUS-09) ----
  coordinatorDashboard(session: Session, campId: string, query: { termId?: string; grade?: string }): Promise<CoordinatorDashboard>;

  // ---- Terms (BUS-10) ----
  terms(session: Session, campId: string): Promise<{ items: { id: string; name: string; status: Term["status"]; startDate: string; endDate: string }[] }>;
  createTerm(session: Session, campId: string, input: { name: string; startDate: string; endDate: string }): Promise<Term>;
  term(session: Session, campId: string, termId: string): Promise<Term>;
  updateTerm(session: Session, campId: string, termId: string, input: TermInput, ifMatch: string): Promise<Term>;
  termPlanning(session: Session, campId: string, termId: string): Promise<TermPlanning>;
  publishTerm(session: Session, campId: string, termId: string, ifMatch: string, key: string): Promise<Term>;
  closeTerm(session: Session, campId: string, termId: string, ifMatch: string): Promise<Term>;

  // ---- Rules and exemptions (BUS-11) ----
  rules(session: Session, campId: string, termId: string): Promise<Rules>;
  previewRules(session: Session, campId: string, termId: string, rules: Omit<Rules, "version">): Promise<RulesPreview>;
  saveRules(session: Session, campId: string, termId: string, rules: Omit<Rules, "version">, ifMatch: string): Promise<Rules>;
  exemptions(session: Session, campId: string, query: { status?: string; type?: string; page?: number }): Promise<{ items: Exemption[]; total: number; households: { id: string; houseNumber: string }[] }>;
  grantExemption(session: Session, campId: string, input: ExemptionInput): Promise<Exemption>;
  updateExemption(session: Session, campId: string, exemptionId: string, input: Partial<ExemptionInput>, ifMatch: string): Promise<Exemption>;
  revokeExemption(session: Session, campId: string, exemptionId: string, reason: string): Promise<Exemption>;
  reasonCodes(session: Session, campId: string): Promise<{ items: ReasonCode[] }>;
  saveReasonCode(session: Session, campId: string, input: Omit<ReasonCode, "id" | "version">, codeId?: string, ifMatch?: string): Promise<ReasonCode>;
  busAudit(session: Session, campId: string, subject: BusAudit["subject"] | "all"): Promise<{ items: BusAudit[] }>;

  // ---- Routes, vehicles, buses, assignment (BUS-12) ----
  routes(session: Session, campId: string): Promise<{ items: Route[]; supervision: SupervisionRule[] }>;
  saveRoute(session: Session, campId: string, input: { name: string; etaEnabled: boolean }, routeId?: string, ifMatch?: string): Promise<Route>;
  deleteRoute(session: Session, campId: string, routeId: string): Promise<void>;
  saveStop(session: Session, campId: string, routeId: string, input: Omit<Stop, "id" | "riders">, stopId?: string): Promise<Route>;
  deleteStop(session: Session, campId: string, stopId: string): Promise<Route>;
  reorderStops(session: Session, campId: string, routeId: string, stopIds: string[], ifMatch: string): Promise<Route>;
  saveSupervision(session: Session, campId: string, rules: Omit<SupervisionRule, "id">[]): Promise<{ supervision: SupervisionRule[] }>;
  vehicles(session: Session, campId: string): Promise<{ items: Vehicle[] }>;
  saveVehicle(session: Session, campId: string, input: Omit<Vehicle, "id" | "version">, vehicleId?: string, ifMatch?: string): Promise<Vehicle>;
  termBuses(session: Session, campId: string, termId: string): Promise<{ items: TermBus[] }>;
  saveTermBus(session: Session, campId: string, termId: string, input: { name: string; routeId: string; vehicleId: string }, busId?: string, ifMatch?: string): Promise<TermBus>;
  proposal(session: Session, campId: string, termId: string): Promise<Proposal | null>;
  generateProposal(session: Session, campId: string, termId: string): Promise<Proposal>;
  moveInProposal(session: Session, campId: string, termId: string, moves: { enrollmentChildId: string; busId: string }[], ifMatch: string): Promise<Proposal>;
  confirmProposal(session: Session, campId: string, termId: string, ifMatch: string, key: string): Promise<{ confirmedAt: string; rosterVersions: number[] }>;

  // ---- Release settings (BUS-13) ----
  releaseSettings(session: Session, campId: string, termId: string): Promise<ReleaseSettings>;
  saveReleaseSettings(session: Session, campId: string, termId: string, input: Omit<ReleaseSettings, "version">, ifMatch: string): Promise<ReleaseSettings>;
  previewRelease(session: Session, campId: string, termId: string, input: Omit<ReleaseSettings, "version">): Promise<ReleasePreview>;
  closeReleaseWindow(session: Session, campId: string, termId: string, windowId: string): Promise<ReleaseSettings>;

  // ---- Roster (BUS-14) ----
  shiftTemplates(session: Session, campId: string, termId: string): Promise<{ items: ShiftTemplate[] }>;
  saveShiftTemplate(session: Session, campId: string, termId: string, input: Omit<ShiftTemplate, "id" | "version">, templateId?: string): Promise<ShiftTemplate>;
  deleteShiftTemplate(session: Session, campId: string, termId: string, templateId: string): Promise<void>;
  blackouts(session: Session, campId: string, termId: string): Promise<{ items: Blackout[]; holidays: { date: string; name: string }[] }>;
  addBlackout(session: Session, campId: string, termId: string, input: { date: string; reason: string; confirm?: boolean }): Promise<Blackout>;
  removeBlackout(session: Session, campId: string, termId: string, blackoutId: string): Promise<void>;
  previewRoster(session: Session, campId: string, termId: string, input: RosterPreviewInput): Promise<RosterPreview>;
  generateRoster(session: Session, campId: string, termId: string, previewId: string, key: string): Promise<RosterVersion>;
  rosterVersions(session: Session, campId: string, termId: string): Promise<{ items: RosterVersion[] }>;
  rosterShifts(session: Session, campId: string, query: { termId: string; busId?: string; date?: string; staffing?: "under"; page?: number }): Promise<{ items: Shift[]; total: number; volunteers: { id: string; name: string; houseNumber?: string }[] }>;
  // Premium: Bus Duty Assistant suggestions (GET/POST …/ai/agents/bus_duty/suggestions, proposed)
  rosterSuggestions(session: Session, campId: string, termId: string): Promise<{ items: RosterSuggestion[] }>;
  decideSuggestion(session: Session, campId: string, termId: string, suggestionId: string, decision: "accept" | "dismiss"): Promise<{ items: RosterSuggestion[] }>;

  // ---- Approvals (BUS-15) ----
  approvals(session: Session, campId: string, query: { status: "pending" | "decided"; type?: ApprovalType; page?: number }): Promise<{ items: Approval[]; total: number }>;
  approval(session: Session, campId: string, approvalId: string): Promise<ApprovalDetail>;
  decideApproval(session: Session, campId: string, approvalId: string, input: { decision: "approve" | "deny"; reasonCode?: string; note?: string }, ifMatch: string, key: string): Promise<Approval>;

  // ---- Notices and templates (BUS-16) ----
  noticeOptions(session: Session, campId: string): Promise<NoticeOptions>;
  audiencePreview(session: Session, campId: string, audience: NoticeAudience): Promise<{ households: number; volunteers: number }>;
  busNotices(session: Session, campId: string, page?: number): Promise<{ items: BusNotice[]; total: number }>;
  sendNotice(session: Session, campId: string, input: NoticeInput, key: string): Promise<BusNotice>;
  statusTemplates(session: Session, campId: string): Promise<{ items: StatusTemplate[] }>;
  saveStatusTemplate(session: Session, campId: string, input: { type: LiveStatusType; message: string }, templateId?: string): Promise<StatusTemplate>;
  deleteStatusTemplate(session: Session, campId: string, templateId: string): Promise<void>;
}
