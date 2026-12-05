// Meetings domain contract: committee meetings, action items, volunteers, reports and documents
// (docs/api-contract.md § Committees, COM-08 to COM-12). `{c}` = /camps/{campId}/committees/{committeeId}.
import type { Session } from "../../contract";
import type {
  ActionItem,
  ActionItemWithMeeting,
  Addendum,
  AgendaInput,
  AgendaItem,
  AttendanceEntry,
  AttendanceStatus,
  CommitteeDocuments,
  CommitteeReport,
  DocFile,
  DocFolder,
  EventVolunteerRoles,
  Meeting,
  MeetingDetail,
  MeetingInput,
  MeetingPage,
  MeetingPatch,
  Minutes,
  Opportunity,
  OpportunityInput,
  OpportunityPage,
  PersonRef,
  VolunteerPage,
} from "./types";

export interface MeetingsApi {
  // GET {c}/meetings?range=upcoming|past&cursor&limit
  committeeMeetings(s: Session, campId: string, committeeId: string, q: { range: "upcoming" | "past"; cursor?: string; limit?: number }): Promise<MeetingPage>;
  // POST {c}/meetings
  scheduleCommitteeMeeting(s: Session, campId: string, committeeId: string, input: MeetingInput): Promise<Meeting>;
  // PATCH {c}/meetings/{meetingId} (If-Match)
  rescheduleCommitteeMeeting(s: Session, campId: string, committeeId: string, meetingId: string, input: MeetingPatch, version: number): Promise<Meeting>;
  // POST {c}/meetings/{meetingId}/cancel
  cancelCommitteeMeeting(s: Session, campId: string, committeeId: string, meetingId: string, reason: string): Promise<Meeting>;
  // GET {c}/meetings/{meetingId}
  committeeMeeting(s: Session, campId: string, committeeId: string, meetingId: string): Promise<MeetingDetail>;
  // PUT {c}/meetings/{meetingId}/agenda (If-Match agendaVersion)
  saveMeetingAgenda(s: Session, campId: string, committeeId: string, meetingId: string, items: AgendaInput[], version: number): Promise<{ agenda: AgendaItem[]; agendaVersion: number }>;
  // PUT {c}/meetings/{meetingId}/attendance (If-Match attendanceVersion)
  saveMeetingAttendance(
    s: Session,
    campId: string,
    committeeId: string,
    meetingId: string,
    entries: { membershipId: string; status: Exclude<AttendanceStatus, "unrecorded"> }[],
    version: number,
  ): Promise<{ attendance: AttendanceEntry[]; attendanceVersion: number }>;
  // PUT {c}/meetings/{meetingId}/minutes (If-Match)
  saveMeetingMinutes(s: Session, campId: string, committeeId: string, meetingId: string, body: string, version: number): Promise<Minutes>;
  // POST {c}/meetings/{meetingId}/minutes/approve (If-Match, Idempotency-Key)
  approveMeetingMinutes(s: Session, campId: string, committeeId: string, meetingId: string, version: number, idempotencyKey: string): Promise<Minutes>;
  // POST {c}/meetings/{meetingId}/minutes/addenda
  addMinutesAddendum(s: Session, campId: string, committeeId: string, meetingId: string, body: string): Promise<Addendum>;
  // POST {c}/meetings/{meetingId}/action-items
  addMeetingActionItem(s: Session, campId: string, committeeId: string, meetingId: string, input: { title: string; assigneeId: string; dueDate?: string }): Promise<ActionItem>;
  // GET {c}/action-items?status=open|done
  committeeActionItems(s: Session, campId: string, committeeId: string, status: "open" | "done"): Promise<{ items: ActionItemWithMeeting[]; nextCursor: string | null }>;
  // PUT {c}/action-items/{itemId}/completion (Idempotency-Key)
  completeActionItem(s: Session, campId: string, committeeId: string, itemId: string, done: boolean, idempotencyKey: string): Promise<ActionItem>;

  // GET {c}/volunteer-opportunities?range
  volunteerOpportunities(s: Session, campId: string, committeeId: string, range: "upcoming" | "past"): Promise<OpportunityPage>;
  // POST {c}/volunteer-opportunities
  createVolunteerOpportunity(s: Session, campId: string, committeeId: string, input: OpportunityInput): Promise<Opportunity>;
  // PATCH {c}/volunteer-opportunities/{id} (If-Match)
  updateVolunteerOpportunity(s: Session, campId: string, committeeId: string, id: string, input: Partial<OpportunityInput>, version: number): Promise<Opportunity>;
  // POST {c}/volunteer-opportunities/{id}/cancel
  cancelVolunteerOpportunity(s: Session, campId: string, committeeId: string, id: string, reason: string): Promise<Opportunity>;
  // POST {c}/volunteer-opportunities/{id}/sign-ups (Idempotency-Key)
  signUpVolunteer(s: Session, campId: string, committeeId: string, id: string, personId: string | undefined, idempotencyKey: string): Promise<Opportunity>;
  // DELETE {c}/volunteer-opportunities/{id}/sign-ups/mine
  withdrawVolunteer(s: Session, campId: string, committeeId: string, id: string): Promise<void>;
  // PUT {c}/volunteer-opportunities/{id}/attendance (If-Match)
  recordVolunteerHours(
    s: Session,
    campId: string,
    committeeId: string,
    id: string,
    entries: { personId: string; attended: boolean; hoursQuarter: number }[],
    version: number,
  ): Promise<Opportunity>;
  // GET {c}/volunteers?fiscalYear&q
  committeeVolunteers(s: Session, campId: string, committeeId: string, q: { fiscalYear?: string; q?: string }): Promise<VolunteerPage>;
  // GET /camps/{campId}/committees/member-candidates?q (verified adults in the camp)
  committeeMemberCandidates(s: Session, campId: string, q?: string): Promise<PersonRef[]>;
  // Composed read of events: GET /camps/{campId}/events?committeeId&scope=upcoming, then GET …/events/{id} (max 10)
  committeeEventVolunteerRoles(s: Session, campId: string, committeeId: string): Promise<EventVolunteerRoles[]>;

  // GET {c}/reports?fiscalYear
  committeeReport(s: Session, campId: string, committeeId: string, fiscalYear?: string): Promise<CommitteeReport>;
  // POST {c}/reports/exports
  exportCommitteeReport(s: Session, campId: string, committeeId: string, fiscalYear: string): Promise<{ downloadUrl: string; expiresAt: string }>;

  // GET {c}/documents-folder, then the folder's children (documents module), scoped to this committee
  committeeDocuments(s: Session, campId: string, committeeId: string, folderId?: string): Promise<CommitteeDocuments>;
  // POST /camps/{campId}/documents { folderId, uploadId, name } (committee folder only)
  uploadCommitteeDocument(s: Session, campId: string, committeeId: string, input: { folderId: string; uploadId: string; name: string; contentType: string; size: number }): Promise<DocFile>;
  // POST /camps/{campId}/documents/folders { parentId, name } (committee tree only)
  createCommitteeFolder(s: Session, campId: string, committeeId: string, input: { parentId: string; name: string }): Promise<DocFolder>;
  // POST /camps/{campId}/documents/{documentId}/archive (shown as Delete in COM-12)
  deleteCommitteeDocument(s: Session, campId: string, committeeId: string, documentId: string): Promise<void>;
}
