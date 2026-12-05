// Committees domain contract: one method per endpoint in docs/api-contract.md § Committees (COM-01 to COM-07).
// `{c}` = /camps/{campId}/committees/{committeeId}. Meetings, volunteers, reports and documents live in other domains.
import type { Session } from "../../contract";
import type {
  ActivityItem,
  AuditEntry,
  Committee,
  CommitteeDashboard,
  CommitteeFormOptions,
  CommitteeInput,
  CommitteePage,
  CommitteePatch,
  CommitteeQuery,
  CommitteeRole,
  Member,
  MemberPage,
  MembershipRequest,
  MyMembership,
  PersonRef,
  Project,
  ProjectDetail,
  ProjectInput,
  ProjectPatch,
  ProjectQuery,
  Task,
  TaskInput,
} from "./types";

type Paged<T> = { items: T[]; nextCursor: string | null };

export interface CommitteesApi {
  // GET /camps/{campId}/committees
  committees(session: Session, campId: string, query: CommitteeQuery): Promise<CommitteePage>;
  // GET /camps/{campId}/committees/form-options (types in scope, parents, budget rights; see report)
  committeeFormOptions(session: Session, campId: string, committeeId?: string): Promise<CommitteeFormOptions>;
  // GET /camps/{campId}/committees/member-candidates?q&committeeId
  committeeCandidates(session: Session, campId: string, query: { q?: string; committeeId?: string; limit?: number }): Promise<PersonRef[]>;
  // POST /camps/{campId}/committees
  createCommittee(session: Session, campId: string, input: CommitteeInput): Promise<Committee>;
  // GET {c}
  committee(session: Session, campId: string, committeeId: string): Promise<Committee>;
  // PATCH {c} (If-Match)
  updateCommittee(session: Session, campId: string, committeeId: string, input: CommitteePatch, version: number): Promise<Committee>;
  // GET {c}/dashboard
  committeeDashboard(session: Session, campId: string, committeeId: string): Promise<CommitteeDashboard>;
  // GET {c}/activity
  committeeActivity(session: Session, campId: string, committeeId: string, cursor?: string): Promise<Paged<ActivityItem>>;
  // POST {c}/join
  joinCommittee(session: Session, campId: string, committeeId: string): Promise<Member>;
  // POST {c}/leave
  leaveCommittee(session: Session, campId: string, committeeId: string): Promise<void>;
  // POST {c}/membership-requests
  requestCommitteeMembership(session: Session, campId: string, committeeId: string, message?: string): Promise<{ requestId: string; status: "pending"; createdAt: string }>;
  // DELETE {c}/membership-requests/mine
  cancelCommitteeRequest(session: Session, campId: string, committeeId: string): Promise<void>;
  // GET {c}/membership-requests?status
  committeeMembershipRequests(session: Session, campId: string, committeeId: string, status: "pending" | "decided"): Promise<Paged<MembershipRequest> & { total: number }>;
  // POST {c}/membership-requests/{requestId}/decision
  decideCommitteeRequest(
    session: Session,
    campId: string,
    committeeId: string,
    requestId: string,
    input: { decision: "approve" | "decline"; reason?: string },
  ): Promise<{ request: MembershipRequest; member?: Member }>;
  // POST {c}/invitations
  inviteCommitteeMembers(
    session: Session,
    campId: string,
    committeeId: string,
    input: { personIds: string[]; message?: string },
  ): Promise<{ invited: Member[]; skipped: { personId: string; name: string; reason: "already_member" | "already_invited" | "not_eligible" }[] }>;
  // DELETE {c}/invitations/{invitationId}
  cancelCommitteeInvitation(session: Session, campId: string, committeeId: string, invitationId: string): Promise<void>;
  // POST {c}/invitations/{invitationId}/response
  respondCommitteeInvitation(session: Session, campId: string, committeeId: string, invitationId: string, accept: boolean): Promise<{ myMembership: MyMembership }>;
  // GET {c}/members?q&role
  committeeMembers(session: Session, campId: string, committeeId: string, query: { q?: string; role?: string }): Promise<MemberPage>;
  // PATCH {c}/members/{membershipId} (If-Match)
  assignCommitteeRole(
    session: Session,
    campId: string,
    committeeId: string,
    membershipId: string,
    input: { role: CommitteeRole; replaceExisting?: boolean },
    version: number,
  ): Promise<{ member: Member; displaced?: Member }>;
  // DELETE {c}/members/{membershipId} { reason }
  removeCommitteeMember(session: Session, campId: string, committeeId: string, membershipId: string, reason: string): Promise<void>;
  // GET {c}/audit?category=membership
  committeeAudit(session: Session, campId: string, committeeId: string, category: "membership"): Promise<Paged<AuditEntry>>;
  // GET {c}/projects
  committeeProjects(session: Session, campId: string, committeeId: string, query: ProjectQuery): Promise<Paged<Project> & { total: number }>;
  // POST {c}/projects
  createCommitteeProject(session: Session, campId: string, committeeId: string, input: ProjectInput): Promise<Project>;
  // GET {c}/projects/{projectId}
  committeeProject(session: Session, campId: string, committeeId: string, projectId: string): Promise<ProjectDetail>;
  // PATCH {c}/projects/{projectId} (If-Match)
  updateCommitteeProject(session: Session, campId: string, committeeId: string, projectId: string, input: ProjectPatch, version: number): Promise<Project>;
  // POST {c}/projects/{projectId}/complete | archive | restore (If-Match)
  transitionCommitteeProject(
    session: Session,
    campId: string,
    committeeId: string,
    projectId: string,
    action: "complete" | "archive" | "restore",
    version: number,
  ): Promise<Project>;
  // GET {c}/projects/{projectId}/activity
  committeeProjectActivity(session: Session, campId: string, committeeId: string, projectId: string): Promise<Paged<AuditEntry>>;
  // POST {c}/projects/{projectId}/tasks
  createCommitteeTask(session: Session, campId: string, committeeId: string, projectId: string, input: TaskInput): Promise<Task>;
  // PATCH {c}/projects/{projectId}/tasks/{taskId} (If-Match)
  updateCommitteeTask(session: Session, campId: string, committeeId: string, projectId: string, taskId: string, input: TaskInput, version: number): Promise<Task>;
  // DELETE {c}/projects/{projectId}/tasks/{taskId}
  deleteCommitteeTask(session: Session, campId: string, committeeId: string, projectId: string, taskId: string): Promise<void>;
  // PUT {c}/projects/{projectId}/tasks/{taskId}/completion
  setCommitteeTaskDone(
    session: Session,
    campId: string,
    committeeId: string,
    projectId: string,
    taskId: string,
    input: { done: boolean; clientTimestamp: string },
  ): Promise<Task>;
}
