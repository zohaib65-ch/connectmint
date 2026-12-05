// Committees domain shapes (docs/api-contract.md § Committees). Mirrors the API; the UI only reads them.
import type { Money } from "@/lib/format/money";

export type PersonRef = { id: string; name: string; avatarUrl: string | null; houseNumber?: string };

export const committeeTypes = ["social", "childrens", "youth", "welcome", "sports", "cultural", "facilities", "other"] as const;
export type CommitteeType = (typeof committeeTypes)[number];
export type CommitteeVisibility = "public" | "private";
export type CommitteeStatus = "active" | "paused" | "archived";

/** Officer and member roles. `secretary` is an officer with member rights (assumption, see report). */
export type CommitteeRole = "chair" | "co_chair" | "secretary" | "treasurer" | "member";
export type MemberRole = CommitteeRole | "invited";
/** The viewer's relationship, as used by the workspace header and other modules' gating. */
export type ViewerCommitteeRole = CommitteeRole | "none";

export type CommitteeIconValue = { kind: "icon"; key: string } | { kind: "logo"; url: string };

export type MyMembership = {
  status: "none" | "pending" | "invited" | "member";
  role?: CommitteeRole;
  invitationId?: string;
};

export type CommitteeSummary = {
  id: string;
  name: string;
  type: CommitteeType;
  description: string;
  icon: CommitteeIconValue;
  visibility: CommitteeVisibility;
  status: CommitteeStatus;
  chair: PersonRef;
  memberCount?: number;
  parent?: { id: string; name: string };
  myMembership: MyMembership;
};

export type Recurrence = "weekly" | "biweekly" | "monthly_weekday" | "monthly_date";
export type MeetingSchedule = { recurrence: Recurrence; startTime: string; durationMinutes: number; place?: string; weekday?: number; dayOfMonth?: number };

export type CommitteeBudget = { fiscalYear: string; allocated: Money; committed: Money; actual: Money; available: Money };

/** What the server says the caller may do here (role, scope and plan already applied). */
export type CommitteeViewer = {
  role: ViewerCommitteeRole;
  isMember: boolean;
  canManage: boolean;
  canManageMembers: boolean;
  canAssignChair: boolean;
  canEdit: boolean;
  canUnarchive: boolean;
  canViewBudget: boolean;
  canAllocateBudget: boolean;
  canRequestFunds: boolean;
  canCreateEvent: boolean;
  /** Secretary, chair, co-chair, or a coordinator or admin in scope (D-064). */
  canDraftMinutes: boolean;
  /** Chair or co-chair only (D-064). */
  canApproveMinutes: boolean;
};

export type Committee = CommitteeSummary & {
  coChair?: PersonRef;
  secretary?: PersonRef;
  treasurer?: PersonRef;
  goals: string[];
  meetingSchedule?: MeetingSchedule;
  subcommittees: { id: string; name: string }[];
  budget?: CommitteeBudget;
  /** Present when the camp lacks the finance feature but the viewer would see the budget (PlanGate). */
  budgetPlanLocked?: boolean;
  conversationId?: string;
  documentsFolderId?: string;
  viewer: CommitteeViewer;
  version: number;
};

export type CommitteeQuery = {
  q?: string;
  type?: CommitteeType[];
  visibility?: CommitteeVisibility;
  status?: CommitteeStatus[];
  membership?: "mine";
  parentless?: boolean;
  cursor?: string;
  limit?: number;
};

export type CommitteePage = { items: CommitteeSummary[]; nextCursor: string | null; total: number; canCreate: boolean };

export type CommitteeInput = {
  name: string;
  type: CommitteeType;
  description: string;
  icon: { kind: "icon"; key: string } | { kind: "logo"; uploadId: string } | { kind: "logo"; url: string };
  visibility: CommitteeVisibility;
  parentCommitteeId?: string | null;
  chairId: string;
  coChairId?: string | null;
  secretaryId?: string | null;
  treasurerId?: string | null;
  initialMemberIds?: string[];
  goals?: string[];
  meetingSchedule?: MeetingSchedule | null;
  budget?: Money | null;
};

export type CommitteePatch = Partial<Omit<CommitteeInput, "initialMemberIds">> & { status?: CommitteeStatus; statusReason?: string };

/** Options for the create form: what the caller may pick. */
export type CommitteeFormOptions = {
  allowedTypes: CommitteeType[];
  canAllocateBudget: boolean;
  financeEnabled: boolean;
  currency: string;
  unallocated: Money;
  parents: { id: string; name: string }[];
  candidates: PersonRef[];
};

export type Member = { membershipId: string; person: PersonRef; role: MemberRole; joinedAt?: string; invitationId?: string; version: number };
export type MemberPage = { items: Member[]; nextCursor: string | null; total: number };

export type MembershipRequest = {
  id: string;
  person: PersonRef;
  message?: string;
  createdAt: string;
  status: "pending" | "approved" | "declined";
  decidedBy?: PersonRef;
  decidedAt?: string;
  reason?: string;
};

export type AuditEntry = { id: string; actor: PersonRef; action: string; before?: string; after?: string; reason?: string; occurredAt: string };

export type ActivityItem = {
  id: string;
  type: "member_joined" | "project_created" | "project_completed" | "minutes_approved" | "event_published" | "committee_updated";
  actor: PersonRef;
  summary: string;
  link: { kind: "member" | "project" | "meeting" | "event" | "committee"; id: string };
  occurredAt: string;
};

export type DashboardMeeting = { id: string; title: string; startsAt: string; endsAt: string; place?: string; agendaCount: number };
export type CommitteeDashboard = {
  counts: { members: number; openProjects: number; overdueTasks: number; upcomingEvents: number };
  nextMeeting?: DashboardMeeting;
  upcomingEvents: { id: string; title: string; startsAt: string; place?: string; hostedBy: string }[];
};

export type ProjectStatus = "not_started" | "in_progress" | "blocked" | "completed" | "archived";
export type Priority = "low" | "medium" | "high";
export type ProjectLink = { id: string; title: string; status: ProjectStatus };

export type Project = {
  id: string;
  title: string;
  description?: string;
  status: ProjectStatus;
  /** For blocked projects, the board column they stay in. */
  stage?: "not_started" | "in_progress";
  priority: Priority;
  owners: PersonRef[];
  deadline?: string;
  taskCounts: { done: number; total: number };
  dependsOn: ProjectLink[];
  neededBy: ProjectLink[];
  updatedAt: string;
  /** Owner, chair, co-chair, ADM or COO in scope (rule 14). */
  canEdit: boolean;
  version: number;
};

export type Task = {
  id: string;
  title: string;
  assignee?: PersonRef;
  dueDate?: string;
  done: boolean;
  doneAt?: string;
  doneBy?: PersonRef;
  createdBy: PersonRef;
  canTick: boolean;
  canEdit: boolean;
  version: number;
};

export type ProjectDetail = Project & { tasks: Task[]; createdBy: PersonRef; createdAt: string };

export type ProjectQuery = {
  q?: string;
  priority?: Priority;
  ownerId?: string;
  deadline?: "overdue" | "week" | "none";
  archived?: boolean;
};

export type ProjectInput = {
  title: string;
  description?: string;
  priority: Priority;
  ownerIds: string[];
  deadline?: string | null;
  dependsOnIds?: string[];
};

export type ProjectPatch = Partial<ProjectInput> & { status?: "not_started" | "in_progress" };
export type TaskInput = { title: string; assigneeId?: string | null; dueDate?: string | null };
