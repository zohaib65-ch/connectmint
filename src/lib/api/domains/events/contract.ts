// Events domain contract: one method per endpoint in docs/api-contract.md § Events.
import type { Session } from "../../contract";
import type {
  ApprovalView,
  CheckInResult,
  EventDetail,
  EventInput,
  EventListQuery,
  EventPage,
  Facility,
  HostOption,
  LifecycleAction,
  MyRegistration,
  Participant,
  Registration,
  RegistrationsPage,
  RegistrationsQuery,
  StageKey,
  Ticket,
  VenueConflict,
} from "./types";

export interface EventsApi {
  // GET /camps/{campId}/events?scope&from&to&committeeId&status&q&registrationOpen&cursor&limit
  events(session: Session, campId: string, query: EventListQuery): Promise<EventPage>;
  // GET /camps/{campId}/events/host-options ("Hosted by" options with publish rights and spending limit)
  eventHostOptions(session: Session, campId: string): Promise<HostOption[]>;
  // GET /camps/{campId}/facilities
  eventFacilities(session: Session, campId: string): Promise<Facility[]>;
  // POST /camps/{campId}/events
  createEvent(session: Session, campId: string, input: EventInput): Promise<EventDetail>;
  // GET /camps/{campId}/events/{eventId}
  event(session: Session, campId: string, eventId: string): Promise<EventDetail>;
  // PATCH /camps/{campId}/events/{eventId} (If-Match)
  updateEvent(session: Session, campId: string, eventId: string, input: Partial<EventInput>, version: number): Promise<EventDetail>;
  // DELETE /camps/{campId}/events/{eventId} (If-Match)
  deleteEvent(session: Session, campId: string, eventId: string, version: number): Promise<void>;
  // POST /camps/{campId}/events/venue-check
  eventVenueCheck(
    session: Session,
    campId: string,
    input: { facilityId: string; startsAt: string; endsAt: string; excludeEventId?: string },
  ): Promise<{ conflicts: VenueConflict[] }>;
  // POST /camps/{campId}/events/{eventId}/submit (If-Match)
  submitEvent(session: Session, campId: string, eventId: string, version: number): Promise<EventDetail>;
  // POST /camps/{campId}/events/{eventId}/publish { mode } (If-Match)
  publishEvent(session: Session, campId: string, eventId: string, mode: "approved" | "direct", version: number): Promise<EventDetail>;
  // POST /camps/{campId}/events/{eventId}/reviews/{stage}/decision (If-Match)
  decideEventStage(
    session: Session,
    campId: string,
    eventId: string,
    stage: StageKey,
    input: { decision: "approve" | "return"; comment?: string },
    version: number,
  ): Promise<EventDetail>;
  // GET /camps/{campId}/events/{eventId}/approval?historyCursor
  eventApproval(session: Session, campId: string, eventId: string, historyCursor?: string): Promise<ApprovalView>;
  // POST /camps/{campId}/events/{eventId}/{complete | closeout/start | closeout/finish | archive | withdraw} (If-Match)
  eventLifecycle(session: Session, campId: string, eventId: string, action: LifecycleAction, version: number): Promise<EventDetail>;
  // POST /camps/{campId}/events/{eventId}/cancel { reason } (If-Match)
  cancelEvent(session: Session, campId: string, eventId: string, reason: string, version: number): Promise<EventDetail>;
  // GET /camps/{campId}/events/{eventId}/registrations/me
  myEventRegistration(session: Session, campId: string, eventId: string): Promise<MyRegistration>;
  // POST /camps/{campId}/events/{eventId}/registrations (Idempotency-Key)
  registerForEvent(
    session: Session,
    campId: string,
    eventId: string,
    input: { attendeePersonIds: string[]; joinWaitlist: boolean; consent?: { accepted: true; consentVersion: number } },
    idempotencyKey: string,
  ): Promise<Registration>;
  // PATCH /camps/{campId}/events/{eventId}/registrations/{registrationId} (If-Match)
  updateEventRegistration(
    session: Session,
    campId: string,
    eventId: string,
    registrationId: string,
    attendeePersonIds: string[],
    version: number,
  ): Promise<Registration>;
  // POST /camps/{campId}/events/{eventId}/registrations/{registrationId}/cancel { reason? }
  cancelEventRegistration(session: Session, campId: string, eventId: string, registrationId: string, reason?: string): Promise<Registration>;
  // GET /camps/{campId}/events/{eventId}/registrations?status&q&checkedIn&consent&hasChildren&sort&page&limit
  eventRegistrations(session: Session, campId: string, eventId: string, query: RegistrationsQuery): Promise<RegistrationsPage>;
  // GET /camps/{campId}/events/{eventId}/registrations/{registrationId}/participants (no-store)
  eventParticipants(session: Session, campId: string, eventId: string, registrationId: string): Promise<{ items: Participant[] }>;
  // POST /camps/{campId}/events/{eventId}/check-ins
  eventCheckIn(
    session: Session,
    campId: string,
    eventId: string,
    input: { ticketToken: string } | { registrationId: string; attendeeIds: string[] },
  ): Promise<CheckInResult>;
  // DELETE /camps/{campId}/events/{eventId}/check-ins/{checkInId}
  undoEventCheckIn(session: Session, campId: string, eventId: string, checkInId: string): Promise<void>;
  // POST /camps/{campId}/events/{eventId}/volunteer-roles/{roleId}/signups
  eventVolunteerSignUp(session: Session, campId: string, eventId: string, roleId: string): Promise<{ roleId: string; filled: number; places: number }>;
  // DELETE /camps/{campId}/events/{eventId}/volunteer-roles/{roleId}/signups/me
  eventVolunteerWithdraw(session: Session, campId: string, eventId: string, roleId: string): Promise<void>;
  // GET /camps/{campId}/tickets/{registrationId}
  eventTicket(session: Session, campId: string, registrationId: string): Promise<Ticket>;
}
