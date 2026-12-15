// Staff hiring contract (M3 Batch 4; docs/api-contract.md § Staff hiring). Household-scoped like the households domain:
// 404 to non-members, 403 without staff.manage, 423 plan_locked without full HomeConnect (hc.roles). Each stage moves
// only when a person calls the matching action; 409 wrong_stage when the record isn't at that step. `key` is the
// Idempotency-Key; `version` the application's version (If-Match, 412 when stale).
import type { Session } from "../../contract";
import type {
  Application,
  ApplicationSummary,
  CheckResultInput,
  ContactRequestInput,
  Directory,
  DirectoryQuery,
  InterviewInput,
  InterviewResultInput,
  OfferInput,
  WorkerListing,
} from "./types";

export interface StaffHiringApi {
  // GET /households/{id}/hiring/directory?q=&role=&availability=&provider= (authorized providers only)
  hiringDirectory(session: Session, householdId: string, query: DirectoryQuery): Promise<Directory>;
  // GET /households/{id}/hiring/listings/{listingId} (public listing; 404 if the provider isn't authorized)
  hiringListing(session: Session, householdId: string, listingId: string): Promise<WorkerListing>;
  // GET /households/{id}/hiring/applications · GET /{applicationId}
  hiringApplications(session: Session, householdId: string): Promise<ApplicationSummary[]>;
  hiringApplication(session: Session, householdId: string, applicationId: string): Promise<Application>;
  // POST /households/{id}/hiring/listings/{listingId}/contact (409 already_open)
  requestContact(session: Session, householdId: string, listingId: string, input: ContactRequestInput, key: string): Promise<Application>;
  // POST /applications/{id}/consent { decision } (relayed by the provider in real mode)
  recordConsent(session: Session, householdId: string, applicationId: string, decision: "granted" | "declined", version: number): Promise<Application>;
  // PUT /applications/{id}/interview · POST /applications/{id}/interview/result
  scheduleInterview(session: Session, householdId: string, applicationId: string, input: InterviewInput, version: number): Promise<Application>;
  recordInterview(session: Session, householdId: string, applicationId: string, input: InterviewResultInput, version: number): Promise<Application>;
  // POST /applications/{id}/checks/{checkId}
  recordCheck(session: Session, householdId: string, applicationId: string, checkId: string, input: CheckResultInput, version: number): Promise<Application>;
  // POST /applications/{id}/offer (409 checks_incomplete) · POST /applications/{id}/offer/answer { decision }
  sendOffer(session: Session, householdId: string, applicationId: string, input: OfferInput, version: number): Promise<Application>;
  recordOfferAnswer(session: Session, householdId: string, applicationId: string, decision: "accepted" | "declined", version: number): Promise<Application>;
  // POST /applications/{id}/assign → the candidate becomes household staff (409 staff_limit)
  assignCandidate(session: Session, householdId: string, applicationId: string, version: number, key: string): Promise<{ application: Application; staffId: string }>;
  // POST /applications/{id}/notes (private to this household) · POST /applications/{id}/close
  addHiringNote(session: Session, householdId: string, applicationId: string, body: string, key: string): Promise<Application>;
  closeApplication(session: Session, householdId: string, applicationId: string, version: number): Promise<Application>;
}
