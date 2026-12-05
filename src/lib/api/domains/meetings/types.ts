// Meetings domain shapes (docs/api-contract.md § Committees: meetings, action items, volunteers, reports, documents).
import type { Money } from "@/lib/format/money";

export type PersonRef = { id: string; name: string; avatarUrl: string | null; houseNumber?: string };

/**
 * What the server lets the caller do in this committee (role, scope and plan applied). Returned with every
 * meetings-domain read so the UI only mirrors the API (addition to the contract, see report).
 */
export type MeetingsViewer = {
  isMember: boolean;
  role: "chair" | "member" | "coordinator" | "admin" | "none";
  canManage: boolean;
  /** Secretary, chair, co-chair, or a coordinator or admin in scope. */
  canDraftMinutes: boolean;
  /** Chair or co-chair only. */
  canApproveMinutes: boolean;
  canManageDocuments: boolean;
  canViewReports: boolean;
  committeeName: string;
  committeeStatus: "active" | "paused" | "archived";
  personId: string;
};

export type MeetingStatus = "scheduled" | "completed" | "cancelled";
export type MinutesStatus = "none" | "draft" | "approved";

export type Meeting = {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  place?: string;
  onlineUrl?: string;
  status: MeetingStatus;
  cancelReason?: string;
  cancelledAt?: string;
  agendaCount: number;
  attendance?: { present: number; apologies: number; absent: number; members: number };
  minutesStatus: MinutesStatus;
  openActionItems: number;
  version: number;
};

export type MeetingSchedule = { summary: string; nextDate?: string; startTime?: string; endTime?: string; place?: string; title?: string };

export type MeetingPage = { items: Meeting[]; nextCursor: string | null; total: number; schedule: MeetingSchedule | null; viewer: MeetingsViewer };

export type AgendaItem = { id: string; title: string; presenter?: PersonRef; minutes?: number; notes?: string };
export type AttendanceStatus = "present" | "apologies" | "absent" | "unrecorded";
export type AttendanceEntry = { membershipId: string; person: PersonRef; status: AttendanceStatus };
export type Addendum = { id: string; body: string; author: PersonRef; createdAt: string };
export type Minutes = {
  status: MinutesStatus;
  body?: string;
  version: number;
  savedAt?: string;
  approvedBy?: PersonRef;
  approvedAt?: string;
  addenda: Addendum[];
};
export type ActionItem = { id: string; meetingId: string; title: string; assignee: PersonRef; dueDate?: string; done: boolean; version: number };
export type ActionItemWithMeeting = ActionItem & { meeting: { id: string; title: string; startsAt: string } };

export type MeetingDetail = Omit<Meeting, "attendance"> & {
  attendanceSummary?: Meeting["attendance"];
  agenda: AgendaItem[];
  agendaVersion: number;
  attendance: AttendanceEntry[];
  attendanceVersion: number;
  attendanceOpen: boolean;
  started: boolean;
  minutes: Minutes;
  actionItems: ActionItem[];
  members: PersonRef[];
  viewer: MeetingsViewer;
};

export type MeetingInput = {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  place?: string;
  onlineUrl?: string;
  agenda?: { title: string }[];
  note?: string;
};
export type MeetingPatch = Partial<Omit<MeetingInput, "agenda" | "note">>;
export type AgendaInput = { id?: string; title: string; presenterId?: string; minutes?: number; notes?: string };

export type OpportunityStatus = "open" | "full" | "cancelled" | "past";
export type Opportunity = {
  id: string;
  title: string;
  description?: string;
  date: string;
  startTime: string;
  endTime: string;
  place: string;
  needed: number;
  filled: number;
  signUps: PersonRef[];
  mySignUp: boolean;
  status: OpportunityStatus;
  cancelReason?: string;
  hoursRecorded: boolean;
  attendance?: { personId: string; attended: boolean; hoursQuarter: number }[];
  version: number;
};
export type OpportunityPage = { items: Opportunity[]; nextCursor: string | null; viewer: MeetingsViewer };
export type OpportunityInput = {
  title: string;
  description?: string;
  date: string;
  startTime: string;
  endTime: string;
  place: string;
  needed: number;
};
export type VolunteerRow = { person: PersonRef; opportunities: number; verifiedHoursQuarter: number; lastVolunteeredOn: string };
export type VolunteerPage = { items: VolunteerRow[]; nextCursor: string | null; total: number; fiscalYears: string[] };
export type EventVolunteerRoles = {
  event: { id: string; title: string; startsAt: string };
  roles: { id: string; name: string; places: number; filled: number }[];
};

export type CommitteeReport = {
  fiscalYear: string;
  fiscalYears: string[];
  members: { now: number; joined: number; left: number; removed: number };
  meetings: { held: number; averageAttendancePercent: number };
  projects: { completed: number; open: number; overdue: number; byPriority: { priority: "high" | "medium" | "low"; completed: number; open: number; overdue: number }[] };
  events: { held: number; items: { id: string; title: string; date: string; attendees: number; status: "completed" | "cancelled" }[] };
  volunteers: { people: number; verifiedHoursQuarter: number };
  budget?: { allocated: Money; committed: Money; actual: Money; available: Money };
  trends?: { month: string; attendancePercent: number; volunteerHoursQuarter: number }[];
  viewer: MeetingsViewer;
};

export type DocFolder = { id: string; name: string; parentId: string | null; documentCount: number; updatedAt: string; readOnly?: boolean };
export type DocFile = {
  id: string;
  folderId: string;
  name: string;
  contentType: string;
  size: number;
  currentVersion: number;
  updatedAt: string;
  updatedBy: { id: string; name: string };
  url: string;
  /** Approved-minutes entries link to their COM-09 meeting instead of a file. */
  meetingId?: string;
};
export type CommitteeDocuments = {
  rootFolderId: string;
  minutesFolderId: string;
  folder: DocFolder;
  path: { id: string; name: string }[];
  folders: DocFolder[];
  files: DocFile[];
  canManage: boolean;
  viewer: MeetingsViewer;
};
